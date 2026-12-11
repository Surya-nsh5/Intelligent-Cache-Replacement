import logging
import math
import os
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent

# Load environment variables from root .env or app-level .env if present
load_dotenv(ROOT_DIR / ".env")
load_dotenv(BASE_DIR / ".env")

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger(__name__)

MODEL_SPECS = {
    "random_forest": {
        "filename": "random_forest_cache.pkl",
        "name": "Random Forest",
        "description": "Ensemble classifier trained on 5 statistical cache features.",
    },
    "naive_bayes": {
        "filename": "naive_bayes_cache.pkl",
        "name": "Naive Bayes",
        "description": "Gaussian Naive Bayes probabilistic eviction classifier.",
    },
    "decision_tree": {
        "filename": "decision_tree_cache.pkl",
        "name": "Decision Tree",
        "description": "Depth-bounded decision tree classifier on recency & access features.",
    },
}

DEFAULT_FEATURES = [
    "last_access_time",
    "access_count",
    "recency_rank",
    "access_type",
    "cache_item",
]

app = Flask(__name__, static_folder=str(BASE_DIR), static_url_path="")

MODELS_DIR = Path(os.getenv("ML_MODELS_DIR", BASE_DIR / "Models"))
LOADED_MODELS = {}


def load_models():
    """Load available scikit-learn cache eviction models from disk."""
    LOADED_MODELS.clear()
    for key, spec in MODEL_SPECS.items():
        model_path = MODELS_DIR / spec["filename"]
        if not model_path.exists():
            logger.warning("Model file not found: %s", model_path)
            continue
        try:
            estimator = joblib.load(model_path)
            features = list(getattr(estimator, "feature_names_in_", DEFAULT_FEATURES))
            LOADED_MODELS[key] = {
                "estimator": estimator,
                "name": spec["name"],
                "description": spec["description"],
                "features": features,
                "path": str(model_path),
            }
            logger.info("Loaded ML model '%s' from %s", key, model_path)
        except Exception as exc:
            logger.error("Failed to load model '%s' from %s: %s", key, model_path, exc)


load_models()


def get_default_model_key():
    """Return the configured default model key if loaded, else the first loaded model."""
    configured = os.getenv("DEFAULT_ML_MODEL", "random_forest").strip().lower()
    if configured in LOADED_MODELS:
        return configured
    if LOADED_MODELS:
        return next(iter(LOADED_MODELS))
    return None


def _parse_finite_number(value, field_name):
    """Parse a numeric feature value and reject NaN/Inf/booleans."""
    if isinstance(value, bool):
        raise ValueError(f"Field '{field_name}' must be numeric, got boolean.")
    num = float(value)
    if not math.isfinite(num):
        raise ValueError(f"Field '{field_name}' must be finite.")
    return num


def _encode_access_type(raw_value):
    """Encode access type ('READ' -> 0, 'WRITE' -> 1) or validate numeric 0/1."""
    if isinstance(raw_value, str):
        normalized = raw_value.strip().upper()
        if normalized == "READ":
            return 0.0
        if normalized == "WRITE":
            return 1.0
        raise ValueError(f"Invalid access_type '{raw_value}'. Expected READ, WRITE, 0, or 1.")
    return _parse_finite_number(raw_value, "access_type")


def build_feature_dataframe(pages, expected_features):
    """Validate incoming cache item statistics and align columns to model expectations."""
    rows = []
    for idx, page in enumerate(pages):
        if not isinstance(page, dict):
            raise ValueError(f"Item at index {idx} must be a JSON object.")

        encoded_access_type = _encode_access_type(
            page.get("access_type", page.get("access_type_encoded", 0))
        )

        normalized = {
            "last_access_time": _parse_finite_number(
                page.get("last_access_time", 0), "last_access_time"
            ),
            "access_count": _parse_finite_number(
                page.get("access_count", 0), "access_count"
            ),
            "recency_rank": _parse_finite_number(
                page.get("recency_rank", 1), "recency_rank"
            ),
            "access_type": encoded_access_type,
            "access_type_encoded": encoded_access_type,
            "cache_item": _parse_finite_number(
                page.get("cache_item", 0), "cache_item"
            ),
        }
        rows.append([normalized[col] for col in expected_features])

    return pd.DataFrame(rows, columns=expected_features)


@app.route("/")
def index():
    return send_from_directory(str(BASE_DIR), "cache.html")


@app.route("/api/health", methods=["GET"])
def health():
    default_key = get_default_model_key()
    return jsonify(
        {
            "status": "ok" if LOADED_MODELS else "degraded",
            "default_model": default_key,
            "loaded_models": list(LOADED_MODELS.keys()),
            "models_count": len(LOADED_MODELS),
        }
    )


@app.route("/api/models", methods=["GET"])
def list_models():
    default_key = get_default_model_key()
    models_info = []
    for key, spec in MODEL_SPECS.items():
        loaded = key in LOADED_MODELS
        models_info.append(
            {
                "id": key,
                "name": spec["name"],
                "description": spec["description"],
                "loaded": loaded,
                "features": LOADED_MODELS[key]["features"] if loaded else [],
            }
        )
    return jsonify({"default_model": default_key, "models": models_info})


@app.route("/predict-evict", methods=["POST"])
def predict_evict():
    if not LOADED_MODELS:
        return jsonify({"error": "No ML models are loaded on the server."}), 503

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Request body must be a valid JSON object."}), 400

    pages = data.get("pages")
    page_ids = data.get("pageIds")
    requested_model = data.get("model")

    if not isinstance(pages, list) or not isinstance(page_ids, list) or not pages:
        return jsonify({"error": "'pages' and 'pageIds' must be non-empty arrays."}), 400

    if len(pages) != len(page_ids):
        return jsonify({"error": "'pages' and 'pageIds' must have the same length."}), 400

    if requested_model:
        model_key = str(requested_model).strip().lower()
        if model_key not in LOADED_MODELS:
            return jsonify(
                {
                    "error": f"Requested model '{requested_model}' is unavailable.",
                    "available_models": list(LOADED_MODELS.keys()),
                }
            ), 400
    else:
        model_key = get_default_model_key()

    model_bundle = LOADED_MODELS[model_key]
    estimator = model_bundle["estimator"]
    expected_features = model_bundle["features"]

    try:
        feature_df = build_feature_dataframe(pages, expected_features)
        probs = estimator.predict_proba(feature_df)

        classes = list(getattr(estimator, "classes_", [0, 1]))
        evict_col = classes.index(1) if 1 in classes else probs.shape[1] - 1

        evict_scores = [float(row[evict_col]) for row in probs]
        evict_index = int(np.argmax(evict_scores))
        evict_page = page_ids[evict_index]

        logger.info(
            "Model '%s' selected page '%s' for eviction (score=%.4f)",
            model_key,
            evict_page,
            evict_scores[evict_index],
        )

        return jsonify(
            {
                "evict": evict_page,
                "model_used": model_key,
                "model_name": model_bundle["name"],
                "confidence": round(evict_scores[evict_index], 4),
                "scores": {
                    str(pid): round(score, 4) for pid, score in zip(page_ids, evict_scores)
                },
            }
        )
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        logger.exception("Unexpected error during eviction prediction")
        return jsonify({"error": "Prediction failed due to an internal server error."}), 500


if __name__ == "__main__":
    host = os.getenv("FLASK_HOST", "127.0.0.1")
    port = int(os.getenv("FLASK_PORT", "5000"))
    debug = os.getenv("FLASK_DEBUG", "false").strip().lower() in {"1", "true", "yes", "on"}
    app.run(host=host, port=port, debug=debug)
