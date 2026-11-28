"""Measure retrieval quality: does the right guide come back for each question?

Run from backend/:  uv run python -m scripts.eval_rag
No LLM calls, so it is free and gives the same result every time.
"""

from sqlalchemy.orm import Session

from app.db.session import get_engine
from app.services.embeddings import get_embedder
from app.services.rag import MIN_SIMILARITY, TOP_K, retrieve

EVAL_SET = [
    ("Why do I need to earth my solar panels?", "solar-earthing-safety"),
    ("What earth resistance should my earth pit have?", "solar-earthing-safety"),
    (
        "My inverter says PV isolation low. What does that mean?",
        "solar-earthing-safety",
    ),
    ("Is it safe after I switch off the inverter?", "solar-earthing-safety"),
    ("How much of a lead-acid battery can I actually use?", "choosing-a-home-battery"),
    (
        "Is LiFePO4 better than lead acid for daily load-shedding?",
        "choosing-a-home-battery",
    ),
    ("Where should I keep my batteries in summer?", "choosing-a-home-battery"),
    ("Can I wash my panels with a pressure washer?", "cleaning-solar-panels-safely"),
    ("What time of day should I clean solar panels?", "cleaning-solar-panels-safely"),
    ("What is a peak sun hour?", "understanding-kwh-m2"),
    ("How many units will a 10 kW system make in a month?", "understanding-kwh-m2"),
    ("Which direction should my panels face in Pakistan?", "understanding-kwh-m2"),
]

# Questions our guides do NOT answer: their best score should stay below the threshold.
OFF_TOPIC = [
    "How do I cook biryani?",
    "How do I make an extension cable?",
    "How do I calculate amps from watts?",
    "What is the capital of France?",
    "Which mobile phone should I buy?",
    "How do I fix a leaking water tap?",
]


def main() -> None:
    embedder = get_embedder()
    hit1 = hitk = 0
    with Session(get_engine()) as session:
        for question, expected in EVAL_SET:
            sources = retrieve(session, embedder, question)
            slugs = [s.slug for s in sources]
            ok1, okk = slugs[:1] == [expected], expected in slugs
            hit1 += ok1
            hitk += okk
            mark = "✓" if ok1 else ("~" if okk else "✗")
            print(f"{mark} {sources[0].score:.2f}  {question}  -> {slugs[0]}")
    n = len(EVAL_SET)
    print()
    print(f"Hit@1: {hit1}/{n} ({100 * hit1 / n:.0f}%)")
    print(f"Hit@{TOP_K}: {hitk}/{n} ({100 * hitk / n:.0f}%)")

    print(f"\nOff-topic (should score below {MIN_SIMILARITY}):")
    blocked = 0
    with Session(get_engine()) as session:
        for question in OFF_TOPIC:
            best = retrieve(session, embedder, question, k=1)[0].score
            ok = best < MIN_SIMILARITY
            blocked += ok
            print(f"{'✓' if ok else '✗'} {best:.2f}  {question}")
    print(f"Blocked: {blocked}/{len(OFF_TOPIC)}")


if __name__ == "__main__":
    main()
