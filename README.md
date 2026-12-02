# ☀️ SolarSense AI Lab

**Home solar intelligence for Pakistan.** One web app that takes real weather data all the way to machine learning, deep learning for computer vision, retrieval-augmented generation and an AI agent. Every part is tested, CI runs on every change, and it is deployed.

**Live demo: [solarsense-ai-lab.vercel.app](https://solarsense-ai-lab.vercel.app)** (the free backend sleeps when idle, so the first request can take about 50 seconds)

Built by an Electrical Engineer moving into AI/ML engineering, to solve a real problem: helping households plan solar panels and battery backup through load-shedding.

![Home page](docs/screenshots/home-1.png)

## What's inside

| Tab | What a homeowner gets | What it demonstrates |
|---|---|---|
| **Solar Forecast** | Tomorrow's sunlight for 5 cities | Supervised ML: feature engineering, time-based split, baseline comparison |
| **Ask Solar** | Answers from our safety guides, with sources | **RAG**: chunking, embeddings, pgvector, grounding, evaluation |
| **Solar Advisor** | An agent that sizes batteries and checks forecasts | **LangGraph agent** with **LangChain tools**, tool calling, guardrails |
| **Solar Planner** | Panels, inverter and backup battery from a seasonal appliance list | Engineering calculations on real monthly sunlight (SQL aggregation) |
| **Panel Doctor** | Upload a panel photo: clean, dusty, bird droppings, snow or damage | **Deep learning / computer vision**: PyTorch transfer learning, MLflow, ONNX serving |
| **Battery Calculator** | Battery size for lead-acid, LiFePO4 or sodium-ion | API design, validation, unit tests |
| **Weather Data** | 3 years of daily sunlight per city | **ETL pipeline**, PostgreSQL, idempotent upserts, scheduling |
| **Usage Patterns** | Which kinds of days each month brings | **Unsupervised ML**: K-Means, silhouette, PCA |
| **Data Check** | Quality report for an inverter CSV | Core Python: generators, decorators, memory benchmarking |
| **DSA Engine** | Sunniest days, best stretches, streaks | **Algorithms**: heap, sliding window, monotonic stack, binary search |
| **Blog** | Guides on earthing safety, batteries, cleaning | Domain knowledge (Electrical Engineering) |

| | |
|---|---|
| ![Ask Solar: answer with sources](docs/screenshots/ask-2.png) | ![Solar Advisor](docs/screenshots/advisor-1.png) |
| ![Panel Doctor: photo check](docs/screenshots/panel-doctor-1.png) | ![Panel Doctor: model card](docs/screenshots/panel-doctor-2.png) |
| ![Solar Forecast](docs/screenshots/forecast-1.png) | ![Usage Patterns](docs/screenshots/patterns-1.png) |

<details>
<summary><strong>More screenshots</strong> (every tab)</summary>

| Tab | Screenshots |
|---|---|
| Home | [1](docs/screenshots/home-1.png) · [2](docs/screenshots/home-2.png) · [3](docs/screenshots/home-3.png) |
| Solar Forecast | [1](docs/screenshots/forecast-1.png) · [2](docs/screenshots/forecast-2.png) |
| Ask Solar | [1](docs/screenshots/ask-1.png) · [2](docs/screenshots/ask-2.png) |
| Solar Advisor | [1](docs/screenshots/advisor-1.png) · [2](docs/screenshots/advisor-2.png) |
| Panel Doctor | [1](docs/screenshots/panel-doctor-1.png) · [2](docs/screenshots/panel-doctor-2.png) |
| Battery Calculator | [1](docs/screenshots/battery-1.png) · [2](docs/screenshots/battery-2.png) |
| Weather Data | [1](docs/screenshots/weather-1.png) · [2](docs/screenshots/weather-2.png) |
| Usage Patterns | [1](docs/screenshots/patterns-1.png) · [2](docs/screenshots/patterns-2.png) |
| Data Check | [1](docs/screenshots/data-check.png) |
| DSA Engine | [1](docs/screenshots/dsa-1.png) · [2](docs/screenshots/dsa-2.png) |
| Blog | [1](docs/screenshots/blog.png) |

</details>

Every tab has a **"How it's built"** button that shows its flow diagram and the technologies it uses.

## Architecture

```mermaid
flowchart LR
    OM[Open-Meteo archive API] -->|daily, GitHub Actions| ETL[ETL pipeline]
    ETL -->|idempotent upsert| DB[(PostgreSQL 17 + pgvector)]
    DB --> TRAIN[Training scripts]
    TRAIN --> ART[Model artifacts]
    MD[Markdown guides] -->|chunk + embed| DB
    DB --> API[FastAPI]
    ART --> API
    API --> RAG[Ask Solar: retrieve + Groq LLM]
    API --> AGENT[Solar Advisor: LangGraph agent]
    CNN[PyTorch training on Mac GPU] -->|ONNX export| ART
    API -->|/api/* proxy| WEB[Next.js app]
```

**Deployment:** Browser → **Vercel** (Next.js; `/api/*` is rewritten to the backend, so there is no CORS) → **Render** (FastAPI in Docker, 512 MB free instance) → **Neon** (PostgreSQL 17 + pgvector). A GitHub Actions job refreshes the weather data every morning, with retries, and fails loudly if a city is missing.

The backend has three layers: **schemas** (Pydantic) → **services** (logic) → **routes** (HTTP). Routes stay thin, so the logic can be tested without a server.

## Results

### Solar forecast (supervised ML)

Next-day sunlight (kWh/m²). The test set is the **last 365 days** and is never shuffled.

| Model | MAE | RMSE | R² | Skill vs baseline |
|---|---|---|---|---|
| Baseline: tomorrow = today | 0.386 | 0.671 | 0.746 | 0% |
| **Linear regression (shipped)** | **0.356** | **0.569** | **0.817** | **+7.8%** |
| Gradient boosting | 0.421 | 0.641 | 0.768 | −9.0% |

The simpler model won: gradient boosting overfits two years of data. Sudden cloudy days can't be predicted from past sunlight alone, so the next step is to add weather-forecast inputs.

### Ask Solar (RAG)

- 4 guides → 27 chunks → `bge-small-en-v1.5` embeddings (CPU) → pgvector cosine search → Groq LLM with a grounding prompt and citations
- **Retrieval Hit@1: 12/12** on an in-scope evaluation set
- **Off-topic questions: 5/6 blocked** by the similarity threshold (0.66, chosen from measured scores). The 6th was refused by the grounding prompt.
- A hallucination found during manual testing (a formula that isn't in the guides) was fixed with a stricter prompt and added to the evaluation set

### Solar Advisor (agent)

- A **LangGraph `StateGraph`**: an agent node and a `ToolNode`, looping through `tools_condition`, with a 12-step limit
- **5 LangChain tools** that wrap the existing services: battery sizing, the forecast (with a factual rating against the 30-day average), sunlight statistics, solar output, and guide search (which reuses the RAG retriever)
- Every number comes from a tool, and the user sees each step the agent took
- Safety rule: the agent only repeats what the guides say and never gives hands-on electrical instructions

### Panel Doctor (deep learning / computer vision)

- **Data:** 6 classes of panel photos (public dataset, CC BY 4.0): 1,662 training, 160 validation and 79 test images. A leakage check on file names confirms no photo appears in two splits.
- **Model:** MobileNetV3 pretrained on ImageNet (transfer learning). First only the new last layer is trained, then the whole network is fine-tuned. Class weights handle the imbalance; early stopping uses validation macro-F1. Trained with PyTorch on the Mac GPU (MPS) and tracked in **MLflow**.
- **Model choice:** Small vs Large were tied on validation (macro-F1 0.849 vs 0.846), so the smaller model shipped. The test set was used once, at the end.

| Metric (79 test photos) | Value |
|---|---|
| Accuracy | **87%** |
| Macro-F1 | **0.85** |
| Weakest class | Physical damage, recall 44% (4 of 9 cracked panels were taken for bird droppings) |

- **Serving:** exported to **ONNX** (6.4 MB) and run with **onnxruntime** + Pillow + NumPy, because PyTorch is too big for a 512 MB server. Export is verified: the ONNX model agrees with PyTorch on 100% of test images. The model adds about 45 MB of RAM and takes about 50 ms per photo; the live service runs at about 180 MB.
- **Honest output:** below 55% confidence the page says "not sure" and asks for a better photo or a technician, instead of guessing. The page shows a model card with the confusion matrix and limitations.

### Solar Planner

Appliances are listed per season (summer April–September, winter November–February), with daytime and backup flags. Panels are sized by the larger of two checks: daily energy ÷ (real monthly sun-hours × 0.8 performance ratio), and the daytime load at midday. The inverter covers peak load with a 25% margin, and the battery covers only the backup items. Sun-hours come from three years of data per city, not a fixed "8 hours of sun".

### Usage Patterns (unsupervised ML)

K-Means over 5,500 days, using sunlight, max temperature, day–night temperature range and log rain (standardised). k = 3 was chosen by silhouette (0.376); PCA keeps 78.9% of the variance.

| Day type | Share | Sunlight |
|---|---|---|
| ☀️ Hot sunny days | 51% | 5.95 kWh/m² |
| 🌥 Cool low-sun days | 36% | 3.74 kWh/m² |
| 🌧 Rainy days | 13% | 4.34 kWh/m² |

Without any labels, the clusters recover Pakistan's seasons: cool low-sun days in winter, hot sunny days before the monsoon, and rain in July and August.

### DSA Engine

Each optimised algorithm is benchmarked against a naive version on real data **and** on worst-case inputs. For example, the monotonic stack is about **200× faster** and the one-pass streak about **700× faster** on worst-case inputs. Random tests comparing each pair found two real bugs: heap tie-breaking and floating-point drift.

## Engineering decisions

- **No data leakage:** forecast features use only earlier days (`shift(1)` before the rolling mean), and a test proves it.
- **No training/serving skew:** the same `build_features()` is used for training and live predictions.
- **Idempotent pipeline:** `INSERT … ON CONFLICT DO UPDATE` on (city, day), so re-running never duplicates rows.
- **Two-layer LLM guardrails:** a similarity threshold (no LLM call when nothing relevant is found) plus a grounding prompt.
- **Judgement in code, not the LLM:** for example, "below average" is computed by the tool, not guessed by the model.
- **Testable AI:** a fake LLM drives the real LangGraph graph in tests, so CI needs no API key.
- **Training and serving are separate:** heavy libraries (scikit-learn, PyTorch) are used only for training. The API serves models from JSON parameters and ONNX, and tests check that it never imports them.

## Security

Audited against a 20-point pre-deploy checklist. Secrets live only in a git-ignored `.env` and the hosting dashboards. Users see generic error messages, while details go to the logs. Every AI, upload and CPU-heavy endpoint is rate-limited per visitor and in total (the real visitor IP is read correctly behind the Vercel and Render proxies). Oversized uploads are refused from the `Content-Length` header before the body is read. Photo uploads accept only JPG, PNG and WEBP, are checked for corruption and decompression bombs, and are not stored. The blog uses a slug allow-list (no path traversal). LLM output is rendered as React elements rather than raw HTML (no XSS). The agent's tools are read-only, and the agent has a step limit. `pip-audit` and `npm audit` report no known vulnerabilities.

## Tech stack

**Backend:** Python 3.12 (uv), FastAPI, Pydantic, SQLAlchemy 2, Alembic, PostgreSQL 17 + pgvector, Pandas, scikit-learn, fastembed, LangChain, LangGraph, Groq, onnxruntime, Pillow, httpx
**Deep learning:** PyTorch, torchvision, MLflow, ONNX
**Frontend:** Next.js 16, TypeScript, Tailwind CSS
**Deployment:** Docker, Render, Vercel, Neon, GitHub Actions (CI + daily data pipeline)
**Quality:** pytest (127 tests), ruff, ESLint, branch protection

## Run locally (macOS)

Prerequisites: Docker Desktop, [uv](https://docs.astral.sh/uv/), Node.js 22+, and a free [Groq API key](https://console.groq.com/) for the AI tabs.

```bash
git clone https://github.com/engrazizullah/solarsense-ai-lab.git
cd solarsense-ai-lab
cp .env.example .env               # fill in your own values, including GROQ_API_KEY

docker compose up -d               # PostgreSQL + pgvector

cd backend
uv sync
uv run alembic upgrade head                          # create tables
uv run python -m scripts.run_pipeline --days 1100    # ~3 years of weather
uv run python -m scripts.train_forecast              # forecast model
uv run python -m scripts.train_clusters              # day-type clusters
uv run python -m scripts.ingest_guides               # embed guides for RAG
uv run python -m scripts.eval_rag                    # retrieval evaluation
uv run uvicorn app.main:app --reload --reload-dir app   # API on :8000 (docs at /docs)

cd ../frontend                     # in a second terminal
npm ci
npm run dev                        # http://localhost:3000
```

Tests: `cd backend && uv run pytest` (no database or API key needed).

Panel Doctor training (optional; the trained model is already in the repo). Download the dataset in "Folder Structure" format into `data/panels/`, then:

```bash
cd ml/panel_doctor
uv sync
uv run python train.py --data ../../data/panels --arch mobilenet_v3_small
uv run mlflow ui --backend-store-uri sqlite:///mlflow.db   # compare runs
uv run python publish.py mobilenet_v3_small                # copy the model into the backend
```

## Project structure

```text
backend/
  app/api/routes/   HTTP endpoints
  app/services/     business logic (battery, profiler, ETL, RAG, DSA)
  app/agent/        LangGraph graph + LangChain tools
  app/ml/           forecast, clustering and Panel Doctor serving, saved models
  app/models/       database tables
  migrations/       Alembic migrations
  scripts/          pipeline, training, ingestion and evaluation CLIs
  tests/            pytest
frontend/
  app/<tab>/        one page per tab
  content/blog/     Markdown guides (also the RAG knowledge base)
  components/       shared UI
  lib/              typed API clients
ml/panel_doctor/    PyTorch training, MLflow tracking, ONNX export (own uv project)
```

## Roadmap

Fair Price Check (installer quotes) · weather-forecast inputs for the forecast model · Panel Doctor trained on local photos, plus battery and cable checks · LLM observability · user accounts.

## Data and licences

Weather data comes from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). Panel photos come from the [solar panel classification](https://universe.roboflow.com/solar-panel-wtfa8/solar-panel-classification-xembb) dataset on Roboflow Universe (CC BY 4.0). The guides are original content and are general information only. Always use a qualified electrician for electrical work.

## Author

**Aziz Ullah**, Electrical Engineer → AI/ML Engineer · [LinkedIn](https://www.linkedin.com/in/chazizullah99/) · [Portfolio](https://engrazizullah.vercel.app/) · [azizch19999@gmail.com](mailto:azizch19999@gmail.com)
