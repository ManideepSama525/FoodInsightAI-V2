"use client";

import { useEffect, useState } from "react";
import { Database, Search, LoaderCircle } from "lucide-react";
import {
  api,
  type Food,
  type FoodNeighborhood,
  type GraphNutrient
} from "@/lib/api";

function measurement(n: GraphNutrient) {
  if (n.amount === null) return "Not reported";
  return `${n.amount} ${n.unit ?? ""}`.trim();
}

function sourceLink(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol)
      ? url.href : null;
  } catch {
    return null;
  }
}

const primary = [
  "energy_kcal", "protein", "total_carbohydrate",
  "total_fat", "fiber", "sodium"
];

export default function KnowledgeGraphPanel() {
  const [query, setQuery] = useState("");
  const [foods, setFoods] = useState<Food[]>([]);
  const [graph, setGraph] = useState<FoodNeighborhood | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;

    Promise.allSettled([
      api.localFoods(),
      api.knowledgeGraphStatus()
    ]).then(([catalog, status]) => {
      if (!active) return;
      if (catalog.status === "fulfilled") {
        setFoods(catalog.value);
      } else {
        setError("Local catalog could not be loaded.");
      }
      setConnected(
        status.status === "fulfilled"
        && status.value.enabled
        && status.value.connected
      );
      setBusy(false);
    });

    return () => { active = false; };
  }, []);

  async function search(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setGraph(null);

    try {
      setFoods(await api.localFoods(query.trim()));
    } catch (e) {
      setFoods([]);
      setError(e instanceof Error ? e.message : "Search failed.");
    } finally {
      setBusy(false);
    }
  }

  async function explore(foodId: number) {
    setBusy(true);
    setError("");
    setGraph(null);

    try {
      const result = await api.foodNeighborhood(foodId);
      setGraph(result);
      setConnected(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Graph lookup failed.");
    } finally {
      setBusy(false);
    }
  }

  const nutrients = [...(graph?.nutrients ?? [])].sort((a, b) => {
    const rank = (key: string) => {
      const i = primary.indexOf(key);
      return i < 0 ? primary.length : i;
    };
    return rank(a.key) - rank(b.key)
      || a.name.localeCompare(b.name);
  });

  const visual = nutrients.slice(0, 6);
  const link = sourceLink(graph?.food.source_url);

  return <>
    <div className="page-intro">
      <p className="eyebrow">NEO4J RELATIONAL EXPLORER</p>
      <h1>Knowledge <em>graph.</em></h1>
      <p>Explore stored food and nutrient relationships with their measurement provenance.</p>
      <p className="source-note">
        Graph status: {connected === null ? "Checking" :
          connected ? "Connected" : "Unavailable"}
      </p>
    </div>

    <form className="search-form" onSubmit={search}>
      <Search size={19}/>
      <input
        aria-label="Search local foods"
        placeholder="Search foods, e.g. hummus or apple"
        value={query}
        maxLength={120}
        onChange={e => setQuery(e.target.value)}
      />
      <button className="button button-primary" disabled={busy}>
        {busy ? <LoaderCircle className="spin" size={16}/> : "Search"}
      </button>
    </form>

    {error && <p className="notice notice-error" role="alert">{error}</p>}

    <section className="detail-panel">
      <div className="list-heading">
        <h2>Local food catalog</h2>
        <span>{foods.length} results</span>
      </div>
      <p className="source-note">Up to 20 results per search.</p>
      <div style={{maxHeight: 320, overflowY: "auto"}}>
        {foods.map(food =>
          <button
            type="button"
            className="result-row"
            disabled={busy}
            key={food.id}
            onClick={() => explore(food.id)}
          >
            <span className="result-avatar"><Database size={18}/></span>
            <span className="result-main">
              <strong>{food.name}</strong>
              <small>{food.category ?? food.source}</small>
            </span>
          </button>
        )}
      </div>
      {!busy && foods.length === 0 &&
        <p className="source-note">No matching foods found.</p>}
    </section>

    {busy && <p role="status">Loading food data...</p>}

    {graph && <section className="detail-panel" aria-live="polite">
      <p className="eyebrow">FOOD NODE #{graph.food.food_id}</p>
      <h2>{graph.food.name}</h2>
      <p>{graph.food.description ?? graph.food.category}</p>
      <p className="source-note">
        Source: {graph.food.source ?? "Not reported"}
      </p>
      {link && <a href={link} target="_blank" rel="noopener noreferrer">
        View original food source
      </a>}

      <h3>Food-to-nutrient relationships</h3>

      {visual.length > 0 ? <>
        <p className="source-note">
          Visual preview: {visual.length} of {nutrients.length} relationships.
          Full measurements appear below.
        </p>

        <svg
          viewBox="0 0 600 350"
          role="img"
          aria-label={`Nutrient relationships for ${graph.food.name}`}
          style={{width: "100%", maxWidth: 760, height: "auto"}}
        >
          {visual.map((n, i) => {
            const angle = i * Math.PI * 2 / visual.length - Math.PI / 2;
            const x = 300 + Math.cos(angle) * 205;
            const y = 175 + Math.sin(angle) * 125;

            return <g key={`${n.key}-${i}`}>
              <line x1="300" y1="175" x2={x} y2={y}
                stroke="currentColor" opacity=".35"/>
              <rect x={x - 66} y={y - 24}
                width="132" height="48" rx="9"
                fill="#e9f2eb" stroke="#73927c"/>
              <title>{n.name}: {measurement(n)}</title>
              <text x={x} y={y - 3} textAnchor="middle"
                fontSize="11" fill="#234331">
                {n.name.length > 20 ? n.name.slice(0, 19) + "..." : n.name}
              </text>
              <text x={x} y={y + 13} textAnchor="middle"
                fontSize="11" fill="#234331">{measurement(n)}</text>
            </g>;
          })}
          <rect x="231" y="144" width="138" height="62" rx="12"
            fill="#25634a"/>
          <text x="300" y="170" textAnchor="middle"
            fill="white" fontSize="14">Selected food</text>
          <text x="300" y="189" textAnchor="middle"
            fill="white" fontSize="12">HAS_NUTRIENT</text>
        </svg>
      </> : <p>No nutrient relationships are available.</p>}

      <h3>All nutrient measurements ({nutrients.length})</h3>

      <div style={{overflowX: "auto"}}>
        <table style={{width: "100%", borderCollapse: "collapse", textAlign: "left"}}>
          <thead>
            <tr>
              {["Nutrient", "Amount", "Basis", "Source", "Derivation"].map(h =>
                <th key={h} scope="col" style={{padding: 12}}>{h}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {nutrients.map((n, i) =>
              <tr key={`${n.key}-${i}`} style={{borderBottom: "1px solid #8884"}}>
                <td style={{padding: 12}}>{n.name}</td>
                <td style={{padding: 12}}>{measurement(n)}</td>
                <td style={{padding: 12}}>
                  {n.basis_g === null ? "Not reported" : `${n.basis_g} g`}
                </td>
                <td style={{padding: 12}}>
                  {n.source ?? "Not reported"}
                  {n.source_nutrient_id && <small style={{display: "block"}}>
                    ID: {n.source_nutrient_id}
                  </small>}
                </td>
                <td style={{padding: 12}}>
                  {n.derivation_description ?? "Not reported"}
                  {n.derivation_source_description &&
                    <small style={{display: "block"}}>
                      {n.derivation_source_description}
                    </small>}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="source-note">
        Measurements are source records, not image-derived estimates.
        Missing graph relationships do not imply zero nutrient content.
        Recipe relationships are outside this food-neighborhood view.
      </p>
    </section>}
  </>;
}
