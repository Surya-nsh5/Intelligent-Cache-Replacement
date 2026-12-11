<div align="center">
  <h1>Intelligent Cache Replacement using Machine Learning</h1>
  <p>A real-time cache replacement simulation workbench powered by trained scikit-learn classifiers alongside traditional LRU, MRU, and LFU eviction heuristics.</p>

  <p>
    <img src="https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white" alt="Python 3.12" />
    <img src="https://img.shields.io/badge/Flask-3.1.2-000000?logo=flask&logoColor=white" alt="Flask 3.1.2" />
    <img src="https://img.shields.io/badge/scikit--learn-1.8.0-F7931E?logo=scikit-learn&logoColor=white" alt="scikit-learn 1.8.0" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-CDN-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  </p>
</div>

---

## Overview

Traditional cache replacement heuristics such as **LRU** (Least Recently Used), **MRU** (Most Recently Used), and **LFU** (Least Frequently Used) follow fixed rules that cannot adapt across shifting access workloads.

**Intelligent Cache Replacement** combines a browser-based interactive cache simulator with a Flask + scikit-learn inference backend. At each cache eviction event, the simulator computes statistical slot features (`last_access_time`, `access_count`, `recency_rank`, `access_type`, `cache_item`) and queries a trained classifier (`Random Forest`, `Naive Bayes`, or `Decision Tree`) via `POST /predict-evict` to select the eviction candidate—falling back automatically to LFU if the backend is unavailable.

---

## Screenshots

### Main Simulation Workbench (Light Mode)
![Main Simulation Workbench](docs/screenshots/dashboard.png)
*Desktop (`1440×900`) view after running the 12-request **Locality Loop** workload with `Random Forest`, displaying live KPI cards, 4-slot cache state with recency/frequency badges, ML eviction confidence scores, and the timestamped activity log.*

### 8-Slot Configuration, `WRITE` Mode & `Naive Bayes`
![8-Slot Cache and Naive Bayes Configuration](docs/screenshots/main-interface.png)
*Expanded 8-slot cache running the **Hot / Cold Mix** trace in `WRITE` access mode using the **Naive Bayes** backend classifier.*

### Policies, ML Feature Vector & Research Paper Access
![Policies and Research Overview](docs/screenshots/feature-overview.png)
*Policy comparison reference cards, real-time ML feature vector breakdown, contributor credits, and modal trigger for the embedded research paper PDF.*

### Mobile Responsive Layout
<p align="center">
  <img src="docs/screenshots/mobile-view.png" alt="Mobile Responsive View" width="360" />
</p>

*Mobile (`390×844`) responsive layout with zero horizontal overflow, adaptive header controls, stacked configuration inputs, and 2-column KPI grid.*

---

## Features

### Fully Implemented
- **Multi-Policy Cache Simulator:** Switch live between `ML-Based (Server)`, `LRU`, `MRU`, and `LFU` eviction strategies.
- **Multi-Model ML Inference:** Select between `Random Forest` (default), `Naive Bayes`, and `Decision Tree` models served dynamically from `IntelligenceCacheReplacement/Models/`.
- **ML Decision Transparency:** Displays the winning eviction candidate, predicted eviction probability, and per-slot candidate scores returned by `/predict-evict`.
- **Automatic Offline Fallback:** Automatically falls back to client-side `LFU` if `/predict-evict` is unreachable or returns an error.
- **Interactive Controls & Trace Runner:** Supports single page requests, `READ`/`WRITE` access type toggling, dynamic capacity resizing (`2–32` slots), comma/space-separated batch trace execution, and 3 built-in sample workloads (`Locality Loop`, `Sequential Scan`, `Hot / Cold Mix`).
- **Filterable Activity Log:** Real-time event log with `All`, `Hits`, `Misses`, and `Evict` filters plus clear/reset actions.
- **Embedded Research Paper Modal:** Accessible dialog viewer for `IntelligentCacheReplacementUsingML.pdf` with keyboard `Escape` dismissal and new-tab fallback.
- **Model Training Scripts:** Reproducible scikit-learn training pipelines in `IntelligenceCacheReplacement/Training Model/` using `cache_dataset.csv` (75,940 labeled records).

### Partially Implemented
- **Model Retraining Workflow:** Training scripts (`decision-tree.py`, `naive-bayes.py`, `random-forest.py`) run offline via CLI; live online retraining from interactive browser sessions is not implemented.
- **Cache Item ID Encoding:** Arbitrary alphanumeric page IDs entered in the browser are hashed modulo `20` to align with the `0–19` `cache_item` integer range in `cache_dataset.csv`.

### Planned
- Side-by-side policy comparison chart running the same trace across ML, LRU, MRU, and LFU simultaneously.
- Custom CSV trace file upload and simulation metric export.
- Containerized `Dockerfile` and GitHub Actions CI test pipeline.

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | HTML5, Vanilla JS (`ES6+`), Tailwind CSS (CDN), Custom CSS | Light-mode simulator UI, slot state rendering, local LRU/MRU/LFU engines, trace runner |
| **Backend** | Python 3.12, Flask `3.1.2`, `python-dotenv` | Static file serving, `/api/health`, `/api/models`, and `/predict-evict` JSON API |
| **ML & Data** | `scikit-learn 1.8.0`, `pandas 2.3.3`, `numpy 2.4.6`, `joblib` | Feature alignment, model training, serialization (`.pkl`), and `predict_proba` inference |
| **Production Server** | `gunicorn 23.0.0` (Linux/macOS) | Optional WSGI server for non-Windows production deployments |
| **Testing** | Python `unittest` | Endpoint, model inference, and input validation tests |

---

## Architecture

```mermaid
flowchart LR
    User["User Browser\n(cache.html + cache.js + cache.css)"]
    Flask["Flask Backend\n(IntelligenceCacheReplacement/app.py)"]
    Models["Trained .pkl Models\n(Random Forest / Naive Bayes / Decision Tree)"]
    Dataset["Dataset\n(cache_dataset.csv · 75,940 rows)"]
    Train["Training Scripts\n(Training Model/*.py)"]

    User -- "GET / (Static UI & PDF)" --> Flask
    User -- "GET /api/health & /api/models" --> Flask
    User -- "POST /predict-evict\n{pages, pageIds, model}" --> Flask
    Flask -- "predict_proba(DataFrame)" --> Models
    Models -- "Eviction candidate & scores" --> Flask
    Flask -- "JSON {evict, confidence, scores}" --> User
    Dataset --> Train
    Train -- "joblib.dump()" --> Models
```

---

## Installation and Setup

### 1. Prerequisites
- **Python 3.11+** (verified on Python `3.12.10`)
- **pip** and **venv**
- **Git**

### 2. Clone the Repository
```bash
git clone https://github.com/Surya-nsh5/Intelligent-Cache-Replacement.git
cd Intelligent-Cache-Replacement
```

### 3. Create Virtual Environment & Install Dependencies

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 4. Configure Environment Variables
Copy the safe template and adjust values if needed:

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

### 5. Start the Application
Run the Flask server from the repository root (or inside `IntelligenceCacheReplacement/`):
```bash
python IntelligenceCacheReplacement/app.py
```
Open **`http://127.0.0.1:5000`** in your browser.

*(Optional — Linux/macOS production WSGI server)*:
```bash
gunicorn --chdir IntelligenceCacheReplacement app:app --bind 0.0.0.0:5000
```

### 6. Retrain Models (Optional)
Pre-trained `.pkl` models are already included in `IntelligenceCacheReplacement/Models/`. To retrain them from `cache_dataset.csv`:
```bash
python "IntelligenceCacheReplacement/Training Model/decision-tree.py"
python "IntelligenceCacheReplacement/Training Model/naive-bayes.py"
python "IntelligenceCacheReplacement/Training Model/random-forest.py"
```

---

## Environment Variables

All configuration variables are documented in [`.env.example`](.env.example). None contain secrets.

| Variable | Default | Description |
| :--- | :--- | :--- |
| `FLASK_HOST` | `127.0.0.1` | Host interface bound by Flask (`0.0.0.0` for container/LAN access). |
| `FLASK_PORT` | `5000` | Port on which the HTTP server listens. |
| `FLASK_DEBUG` | `false` | Enables Flask debug/reloader mode when `true`. Keep `false` in production. |
| `LOG_LEVEL` | `INFO` | Python logging level (`DEBUG`, `INFO`, `WARNING`, `ERROR`). |
| `DEFAULT_ML_MODEL` | `random_forest` | Default classifier used when `/predict-evict` omits `model` (`random_forest`, `naive_bayes`, `decision_tree`). |
| `ML_MODELS_DIR` | *(auto)* | Optional override path to the folder containing `.pkl` models (defaults to `IntelligenceCacheReplacement/Models`). |

---

## Project Structure

```text
Intelligent-Cache-Replacement/
├── .env.example                         # Safe environment variable template
├── .gitignore                           # Git ignore rules for Python, envs, logs, IDE & OS files
├── README.md                            # Project documentation
├── requirements.txt                     # Root wrapper pointing to app requirements
├── docs/
│   └── screenshots/                     # Verified application screenshots
│       ├── dashboard.png
│       ├── main-interface.png
│       ├── feature-overview.png
│       └── mobile-view.png
├── tests/
│   └── test_app.py                      # Backend API & model inference unit tests
└── IntelligenceCacheReplacement/
    ├── app.py                           # Flask server & ML eviction inference API
    ├── cache.html                       # Light-mode simulation workbench UI
    ├── cache_dataset.csv                # 75,940-row labeled training dataset
    ├── IntelligentCacheReplacementUsingML.pdf
    ├── requirements.txt                 # Pinned Python dependencies
    ├── CSS/
    │   └── cache.css                    # Design tokens, slot states, log & scrollbar styling
    ├── JavaScript/
    │   └── cache.js                     # Cache engine, trace runner, LRU/MRU/LFU & API client
    ├── Models/
    │   ├── decision_tree_cache.pkl
    │   ├── naive_bayes_cache.pkl
    │   └── random_forest_cache.pkl
    └── Training Model/
        ├── decision-tree.py
        ├── naive-bayes.py
        └── random-forest.py
```

---

## Usage Guide

1. **Single Page Requests:** Enter a page identifier (e.g., `A`, `B`, `12`) in **Page Request**, toggle `READ` or `WRITE`, and press `Enter` or click **Request**.
2. **Choose Policy & Model:** Select `ML-Based (Server)` and pick `Random Forest`, `Naive Bayes`, or `Decision Tree`, or compare against `LRU`, `MRU`, or `LFU`.
3. **Adjust Capacity:** Use the `−` / `+` stepper (or type a number between `2` and `32`) to resize cache slots.
4. **Run Batch Traces:** Paste a comma- or space-separated sequence into **Batch Trace** and click **Run Sequence**, or click **Locality Loop**, **Sequential Scan**, or **Hot / Cold Mix**.
5. **Inspect Results:** Review hit rate, slot recency (`#1` = most recent) and access frequency (`N× hit/ref`), the **Last eviction** confidence breakdown, and filterable **Activity Log** entries.

---

## Testing & Verification

Run Python syntax checks and the automated backend test suite:

```bash
python -m py_compile IntelligenceCacheReplacement/app.py "IntelligenceCacheReplacement/Training Model/decision-tree.py" "IntelligenceCacheReplacement/Training Model/naive-bayes.py" "IntelligenceCacheReplacement/Training Model/random-forest.py" tests/test_app.py
python -m unittest discover -s tests -v
```

`tests/test_app.py` verifies:
- `GET /` serves the light-mode UI HTML.
- `GET /api/health` and `GET /api/models` report all 3 loaded models.
- `POST /predict-evict` returns valid eviction selections and probability scores for `random_forest`, `naive_bayes`, and `decision_tree`.
- Malformed, empty, mismatched, or unknown-model payloads cleanly return HTTP `400` without leaking stack traces.

---

## Security

- **Environment Isolation:** Configuration is loaded via `.env` (excluded by `.gitignore`) with safe defaults in `.env.example`.
- **Input Validation:** `/predict-evict` validates JSON structure, array length alignment, finite numeric features (rejecting `NaN`/`Inf`/booleans), `access_type` values, and model keys.
- **XSS-Safe Rendering:** Frontend slot IDs and activity log entries are inserted via `textContent` rather than raw `innerHTML` string interpolation.
- **Error Handling:** Internal exceptions are logged server-side and never returned as raw tracebacks in HTTP JSON responses.
- **Scope Note:** The simulator is a single-user local/research workbench without user accounts, authentication, or a database.

---

## Roadmap

- [x] Redesign simulator UI in a unified, responsive light mode
- [x] Support all three trained models (`Random Forest`, `Naive Bayes`, `Decision Tree`) via `/predict-evict`
- [x] Add `READ`/`WRITE` toggle, capacity stepper (`2–32`), batch trace runner, and log filters
- [x] Add `.gitignore`, `.env.example`, and automated `unittest` suite
- [ ] Add side-by-side policy comparison charts for identical trace replays
- [ ] Add CSV trace upload and downloadable simulation reports
- [ ] Add Dockerfile and CI workflow

---

## Contributing

Contributions are welcome:
1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Follow existing code structure and add or update tests in `tests/`.
3. Verify all tests pass (`python -m unittest discover -s tests -v`).
4. Open a pull request describing your changes.

---

## License

No `LICENSE` file is currently included in this repository. Please contact the repository owner before redistributing or using this project under open-source terms.

---

## Authors & Acknowledgements

- **Suryansh Chauhan** — Project Author ([GitHub](https://github.com/Surya-nsh5))
- **Ashutosh Negi** — Co-Contributor

Built with [Flask](https://flask.palletsprojects.com/), [scikit-learn](https://scikit-learn.org/), [pandas](https://pandas.pydata.org/), [NumPy](https://numpy.org/), and [Tailwind CSS](https://tailwindcss.com/).
