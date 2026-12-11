import sys
import unittest
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent.parent / "IntelligenceCacheReplacement"
sys.path.insert(0, str(APP_DIR))

import app as cache_app  # noqa: E402


class CacheReplacementAppTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cache_app.app.config["TESTING"] = True
        cls.client = cache_app.app.test_client()

    def test_index_serves_light_mode_html(self):
        with self.client.get("/") as resp:
            self.assertEqual(resp.status_code, 200)
            html = resp.get_data(as_text=True)
        self.assertIn("Intelligent Cache Replacement", html)
        self.assertIn("bg-slate-50", html)
        self.assertIn("JavaScript/cache.js", html)

    def test_health_endpoint(self):
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        payload = resp.get_json()
        self.assertEqual(payload["status"], "ok")
        self.assertEqual(payload["models_count"], 3)
        self.assertIn("random_forest", payload["loaded_models"])
        self.assertIn("naive_bayes", payload["loaded_models"])
        self.assertIn("decision_tree", payload["loaded_models"])

    def test_models_endpoint(self):
        resp = self.client.get("/api/models")
        self.assertEqual(resp.status_code, 200)
        payload = resp.get_json()
        self.assertEqual(payload["default_model"], "random_forest")
        model_ids = {m["id"]: m for m in payload["models"]}
        self.assertTrue(model_ids["random_forest"]["loaded"])
        self.assertTrue(model_ids["naive_bayes"]["loaded"])
        self.assertTrue(model_ids["decision_tree"]["loaded"])

    def test_predict_evict_all_models(self):
        sample_payload = {
            "pageIds": ["A", "B", "C", "D"],
            "pages": [
                {"last_access_time": 0, "access_count": 5, "recency_rank": 1, "access_type": "READ", "cache_item": 1},
                {"last_access_time": 4, "access_count": 1, "recency_rank": 4, "access_type": "WRITE", "cache_item": 2},
                {"last_access_time": 2, "access_count": 3, "recency_rank": 2, "access_type": 0, "cache_item": 3},
                {"last_access_time": 3, "access_count": 2, "recency_rank": 3, "access_type": 1, "cache_item": 4},
            ],
        }

        for model_key in ("random_forest", "naive_bayes", "decision_tree"):
            with self.subTest(model=model_key):
                resp = self.client.post(
                    "/predict-evict",
                    json={**sample_payload, "model": model_key},
                )
                self.assertEqual(resp.status_code, 200)
                data = resp.get_json()
                self.assertIn(data["evict"], sample_payload["pageIds"])
                self.assertEqual(data["model_used"], model_key)
                self.assertIsInstance(data["confidence"], float)
                self.assertEqual(set(data["scores"].keys()), set(sample_payload["pageIds"]))

    def test_predict_evict_rejects_invalid_inputs(self):
        cases = [
            {},
            {"pages": [], "pageIds": []},
            {"pages": [{"last_access_time": 1}], "pageIds": ["A", "B"]},
            {
                "pages": [{"last_access_time": "bad", "access_count": 1, "recency_rank": 1, "access_type": 0, "cache_item": 1}],
                "pageIds": ["A"],
            },
            {
                "pages": [{"last_access_time": 1, "access_count": 1, "recency_rank": 1, "access_type": "INVALID", "cache_item": 1}],
                "pageIds": ["A"],
            },
            {
                "pages": [{"last_access_time": 1, "access_count": 1, "recency_rank": 1, "access_type": 0, "cache_item": 1}],
                "pageIds": ["A"],
                "model": "nonexistent_model",
            },
        ]

        for body in cases:
            with self.subTest(body=body):
                resp = self.client.post("/predict-evict", json=body)
                self.assertEqual(resp.status_code, 400)
                self.assertIn("error", resp.get_json())


if __name__ == "__main__":
    unittest.main()
