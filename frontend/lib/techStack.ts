// What each tab is built with: shown by the "How it's built" button at the bottom of every page.
// Keep this honest: list only what the code really uses.

export type Step = { label: string; detail: string };
export type TechGroup = { group: string; items: string[] };
export type TechInfo = { summary: string; flow: Step[]; tech: TechGroup[]; ideas: string[] };

export const TECH: Record<string, TechInfo> = {
  home: {
    summary: "The whole system: a Next.js website on Vercel, a FastAPI service in Docker on Render, and PostgreSQL on Neon.",
    flow: [
      { label: "Browser", detail: "You use the website" },
      { label: "Vercel", detail: "Next.js pages; /api/* forwarded to the backend" },
      { label: "Render", detail: "FastAPI in a Docker container (512 MB)" },
      { label: "Neon", detail: "PostgreSQL + pgvector" },
      { label: "Groq · Open-Meteo", detail: "LLM answers · weather data" },
    ],
    tech: [
      { group: "Frontend", items: ["Next.js 16", "React", "TypeScript", "Tailwind CSS v4"] },
      { group: "Backend", items: ["Python 3.12", "FastAPI", "Pydantic", "SQLAlchemy", "Alembic"] },
      { group: "Data & AI", items: ["PostgreSQL 17", "pgvector", "scikit-learn", "NumPy", "LangGraph", "Groq LLM"] },
      { group: "Engineering", items: ["Docker", "GitHub Actions CI", "pytest", "ruff", "uv", "Daily scheduled job"] },
    ],
    ideas: [
      "Same-origin rewrite: the browser never calls the backend directly, so no CORS is needed.",
      "Every pull request runs tests, lint and a preview build before it can merge.",
      "Security: rate limits, input validation, upload limits, secrets only in environment variables.",
    ],
  },
  forecast: {
    summary: "Supervised machine learning: predicts tomorrow's sunlight from the last few days of real weather.",
    flow: [
      { label: "Open-Meteo", detail: "3 years of daily weather, 5 cities" },
      { label: "Daily pipeline", detail: "GitHub Actions, 07:17 every morning" },
      { label: "PostgreSQL", detail: "weather_daily table" },
      { label: "Features", detail: "lags, 7-day average, season (sin/cos)" },
      { label: "Model", detail: "Linear regression vs baseline" },
      { label: "API → chart", detail: "FastAPI → Next.js" },
    ],
    tech: [
      { group: "Machine learning", items: ["Regression", "Time-based train/test split", "Baseline comparison", "MAE · RMSE · R²"] },
      { group: "Libraries", items: ["pandas", "scikit-learn (training)", "NumPy (serving)"] },
      { group: "Backend", items: ["FastAPI", "SQLAlchemy", "PostgreSQL"] },
    ],
    ideas: [
      "No data leakage: every feature uses only past days (shift(1)).",
      "The model must beat a simple baseline (tomorrow = today), and it does by 7.8%.",
      "Served with NumPy from saved weights, so the 80 MB scikit-learn library stays out of the server.",
    ],
  },
  ask: {
    summary: "Retrieval-augmented generation (RAG): answers only from our own guides, with sources shown.",
    flow: [
      { label: "Question", detail: "Your text" },
      { label: "Embedding", detail: "bge-small → 384 numbers" },
      { label: "Vector search", detail: "pgvector cosine, top 4 sections" },
      { label: "Threshold", detail: "Below 0.66 similarity → refuse" },
      { label: "LLM", detail: "Groq, grounded prompt" },
      { label: "Answer", detail: "With [1] [2] citations" },
    ],
    tech: [
      { group: "GenAI", items: ["RAG", "Embeddings (fastembed, bge-small-en-v1.5)", "Prompt engineering", "Citations"] },
      { group: "Data", items: ["pgvector", "PostgreSQL", "Chunking by heading"] },
      { group: "Quality & safety", items: ["Retrieval eval (Hit@1 12/12)", "Off-topic guardrail", "Rate limiting"] },
    ],
    ideas: [
      "The guides are split into 27 chunks; each chunk is stored with its vector.",
      "Questions the guides don't cover are refused instead of guessed.",
      "The same Markdown files power the blog and the AI, so there is one source of truth.",
    ],
  },
  advisor: {
    summary: "An AI agent: the LLM decides which tools to call, reads their results, and repeats until it can answer.",
    flow: [
      { label: "Your message", detail: "Chat history" },
      { label: "Agent node", detail: "LLM with tools attached" },
      { label: "Tool calls", detail: "forecast · sunlight stats · battery · output · guides" },
      { label: "Tool node", detail: "Runs tools, returns results" },
      { label: "Loop", detail: "Up to 12 steps" },
      { label: "Answer", detail: "Plus the steps it took" },
    ],
    tech: [
      { group: "Agents", items: ["LangGraph StateGraph", "LangChain tools", "Tool calling", "ChatGroq"] },
      { group: "Safety", items: ["Read-only tools", "Step limit", "No hands-on electrical instructions", "Rate limiting"] },
      { group: "Testing", items: ["Scripted fake LLM in tests", "pytest"] },
    ],
    ideas: [
      "Tools give facts (real data, exact maths); the LLM only decides and explains.",
      "If the step limit is reached, the agent stops safely instead of looping.",
    ],
  },
  solar: {
    summary: "Engineering calculator: turns a seasonal appliance list into panels, inverter and battery, using real city sunlight.",
    flow: [
      { label: "Load list", detail: "Watts × qty × hours, by season" },
      { label: "Real sun-hours", detail: "Monthly averages from 3 years of data" },
      { label: "Energy check", detail: "kWh ÷ (sun-hours × 0.8)" },
      { label: "Midday check", detail: "Daytime load ÷ 0.75" },
      { label: "System", detail: "Panels · inverter · roof area" },
      { label: "Battery", detail: "Backup items only" },
    ],
    tech: [
      { group: "Backend", items: ["FastAPI", "Pydantic validation", "SQL aggregation (average per month)"] },
      { group: "Engineering", items: ["Seasonal loads", "Performance ratio", "Inverter surge margin", "DC/AC ratio"] },
      { group: "Quality", items: ["14 unit tests", "Hand-checked example"] },
    ],
    ideas: [
      "Uses real data instead of a fixed '8 hours of sun': monsoon months lower the summer average.",
      "The larger of two checks wins, so an AC can run on solar at noon.",
    ],
  },
  panelDoctor: {
    summary: "Deep learning for computer vision: a CNN fine-tuned with PyTorch on labelled panel photos, served without PyTorch.",
    flow: [
      { label: "Dataset", detail: "6 classes · train / valid / test · leakage check" },
      { label: "Transfer learning", detail: "MobileNetV3 (ImageNet) · new last layer" },
      { label: "Train on Mac GPU", detail: "PyTorch MPS · head, then fine-tune · class weights" },
      { label: "Track & choose", detail: "MLflow · Small vs Large chosen on validation" },
      { label: "Export", detail: "ONNX (6 MB) · checked equal to PyTorch" },
      { label: "Serve", detail: "FastAPI + onnxruntime · ~50 ms per photo" },
    ],
    tech: [
      { group: "Training", items: ["PyTorch", "torchvision", "Data augmentation", "Early stopping", "MLflow"] },
      { group: "Serving", items: ["ONNX", "onnxruntime", "Pillow", "NumPy", "FastAPI"] },
      { group: "Safety", items: ["Image type & size checks", "Decompression-bomb guard", "Rate limit", "Photos not stored"] },
      { group: "Quality", items: ["Macro-F1", "Confusion matrix", "14 tests", "Model card"] },
    ],
    ideas: [
      "PyTorch is too big for a 512 MB server, so the model is exported to ONNX and runs with onnxruntime (+45 MB).",
      "The model was chosen on validation and the test set was used once, so the reported score is honest.",
      "Low confidence says 'not sure' instead of guessing; the weak class (cracks) is shown openly.",
    ],
  },
  battery: {
    summary: "Battery bank sizing for three chemistries: a pure, tested calculation.",
    flow: [
      { label: "Appliances", detail: "Total watts" },
      { label: "Backup hours", detail: "Energy needed (Wh)" },
      { label: "Losses", detail: "Inverter · battery efficiency · usable depth" },
      { label: "Bank size", detail: "Wh → Ah at 12/24/48 V" },
    ],
    tech: [
      { group: "Backend", items: ["FastAPI", "Pydantic", "Pure service functions"] },
      { group: "Quality", items: ["pytest", "Input limits (422 errors)"] },
    ],
    ideas: ["Same function is reused by the Solar Planner and the Solar Advisor agent."],
  },
  weather: {
    summary: "Data engineering: an automatic ETL pipeline that keeps 5 cities' weather up to date.",
    flow: [
      { label: "Extract", detail: "Open-Meteo archive API" },
      { label: "Transform", detail: "MJ → kWh, validate values" },
      { label: "Load", detail: "Upsert: no duplicates on re-run" },
      { label: "Schedule", detail: "GitHub Actions daily, retries with backoff" },
      { label: "Serve", detail: "Summary + daily API" },
    ],
    tech: [
      { group: "Data", items: ["PostgreSQL", "SQLAlchemy", "Alembic migrations", "Unique (city, day)"] },
      { group: "Reliability", items: ["Retries + exponential backoff", "Fails loudly if a city is missing", "Idempotent jobs"] },
      { group: "Ops", items: ["GitHub Actions cron", "Encrypted secrets"] },
    ],
    ideas: ["Re-running the job never duplicates rows, so retries and backfills are safe."],
  },
  patterns: {
    summary: "Unsupervised machine learning: groups 5,500 days into kinds of solar days, without labels.",
    flow: [
      { label: "Daily weather", detail: "5 cities × 1,100 days" },
      { label: "Features", detail: "sunlight · max temp · day-night range · log rain" },
      { label: "Scale", detail: "StandardScaler" },
      { label: "K-Means", detail: "k chosen by silhouette score" },
      { label: "PCA", detail: "2-D picture of the groups" },
      { label: "Names", detail: "From each group's centre" },
    ],
    tech: [
      { group: "Machine learning", items: ["K-Means clustering", "Silhouette + elbow", "PCA", "Feature scaling"] },
      { group: "Libraries", items: ["scikit-learn (training)", "NumPy (serving)"] },
    ],
    ideas: ["Clusters are named automatically from their centres, not by hand."],
  },
  dataCheck: {
    summary: "Core Python: a streaming CSV profiler written with classes, no pandas needed.",
    flow: [
      { label: "Upload", detail: "CSV, max 5 MB (checked before reading)" },
      { label: "Stream", detail: "Read row by row" },
      { label: "Profile", detail: "Type, missing, unique, min/max/mean" },
      { label: "Report", detail: "Duplicates and data problems" },
    ],
    tech: [
      { group: "Python", items: ["OOP classes", "Generators", "csv module", "Type hints", "Dataclasses"] },
      { group: "Safety", items: ["Upload size limit", "Never trusts the file name", "Rate limiting"] },
    ],
    ideas: ["Reads one row at a time, so memory stays flat even for large files."],
  },
  dsa: {
    summary: "Data structures and algorithms on real sunlight, each compared with a slow version and timed.",
    flow: [
      { label: "Sorted days", detail: "From PostgreSQL" },
      { label: "5 algorithms", detail: "Heap · sliding window · stack · one pass · binary search" },
      { label: "Check", detail: "Same answer as the naive version" },
      { label: "Benchmark", detail: "Real data and worst case" },
    ],
    tech: [
      { group: "DSA", items: ["Heap (top-k)", "Sliding window", "Monotonic stack", "Binary search", "Big-O"] },
      { group: "Quality", items: ["Property tests vs naive versions", "Timings"] },
    ],
    ideas: ["Each fast algorithm is proven correct against a simple version before it is timed."],
  },
  blog: {
    summary: "Guides written in Markdown, turned into pages at build time; the same files feed Ask Solar.",
    flow: [
      { label: "Markdown", detail: "content/blog/*.md" },
      { label: "Build", detail: "marked → HTML, static pages" },
      { label: "Website", detail: "Typography styles" },
      { label: "Ask Solar", detail: "Same files → RAG chunks" },
    ],
    tech: [
      { group: "Frontend", items: ["Next.js static generation", "marked", "@tailwindcss/typography"] },
      { group: "Safety", items: ["Slug allow-list (no path tricks)"] },
    ],
    ideas: ["One source of truth: updating a guide updates both the blog and the AI's knowledge."],
  },
};
