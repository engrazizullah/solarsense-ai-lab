"""Turn text into vectors with a small local model (CPU only, no API key)."""

from functools import lru_cache
from typing import Protocol

MODEL_NAME = "BAAI/bge-small-en-v1.5"  # 384 dimensions, ~70 MB, runs on CPU


class Embedder(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]: ...


class FastEmbedder:
    def __init__(self, model_name: str = MODEL_NAME) -> None:
        from fastembed import TextEmbedding  # heavy import: only when really used

        # One thread: smaller ONNX Runtime memory pools on a 512 MB host.
        self._model = TextEmbedding(model_name, threads=1)

    def embed(self, texts: list[str]) -> list[list[float]]:
        return [vector.tolist() for vector in self._model.embed(texts)]


@lru_cache
def get_embedder() -> Embedder:
    """Load the model once per process (it takes a few seconds)."""
    return FastEmbedder()
