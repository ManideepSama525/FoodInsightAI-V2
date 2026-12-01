import unittest

from backend.app.services.food_analysis_router import (
    _load_compatibility_config,
    route_food_analysis,
)


class RecognitionPackagingTests(unittest.TestCase):

    def test_all_high_confidence_classes(self):
        config = _load_compatibility_config()
        classes = config["class_map"]

        self.assertEqual(len(classes), 116)
        self.assertEqual(len(config["freshness_categories"]), 24)

        self.assertEqual(
            sum(source == "food101" for source, _ in classes),
            101,
        )

        self.assertEqual(
            sum(source == "indian" for source, _ in classes),
            15,
        )

        for source, label in classes:
            with self.subTest(source=source, label=label):
                result = route_food_analysis(
                    model_source=source,
                    predicted_food=label,
                    confidence=0.99,
                    needs_review=False,
                )

                self.assertEqual(result.status, "PARTIAL")
                self.assertEqual(result.freshness, "UNSUPPORTED")
                self.assertEqual(result.nutrition, "LOOKUP_CANDIDATE")
                self.assertEqual(result.recipe, "LOOKUP_CANDIDATE")
                self.assertEqual(result.fraud, "NOT_VALIDATED")
                self.assertFalse(result.requires_review)

    def test_review_required(self):
        for source in ("food101", "indian"):
            result = route_food_analysis(
                model_source=source,
                predicted_food=None,
                confidence=0.10,
                needs_review=True,
            )

            self.assertTrue(result.requires_review)
            self.assertEqual(result.status, "REVIEW_REQUIRED")

            for field in ("freshness", "nutrition", "recipe", "fraud"):
                self.assertEqual(getattr(result, field), "NOT_RUN")

    def test_unknown_class_rejected(self):
        for source in ("food101", "indian"):
            with self.assertRaises(ValueError):
                route_food_analysis(
                    model_source=source,
                    predicted_food="__unknown_test_class__",
                    confidence=0.99,
                    needs_review=False,
                )


if __name__ == "__main__":
    unittest.main()
