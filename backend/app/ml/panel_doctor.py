"""Panel Doctor: classify a solar panel photo with the exported CNN.

The model was trained with PyTorch (ml/panel_doctor/train.py) and exported to
ONNX. Here we serve it with onnxruntime + Pillow + NumPy only: PyTorch alone
would need several hundred MB, more than the 512 MB server has.

The preprocessing below must match training exactly (resize to 224x224 with
bilinear, scale to 0-1, normalise with ImageNet mean/std); train.py checks
that this NumPy version gives the same numbers as the PyTorch one.
"""

import io
import json
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

ARTIFACT_DIR = Path(__file__).parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "panel_doctor.onnx"
META_PATH = ARTIFACT_DIR / "panel_doctor.json"

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_PIXELS = 40_000_000  # ~40 MP: bigger "images" are rejected (decompression bombs)
MIN_SIDE = 32
LOW_CONFIDENCE = 0.55  # below this we say "not sure" instead of a firm answer

ADVICE: dict[str, dict[str, str]] = {
    "Clean": {
        "title": "Panel looks clean",
        "severity": "ok",
        "advice": "No action needed. Keep a regular cleaning routine.",
    },
    "Dusty": {
        "title": "Dust layer",
        "severity": "medium",
        "advice": (
            "Dust can cut output noticeably in dry months. Clean with plain water "
            "and a soft brush, early morning or evening when panels are cool."
        ),
    },
    "Bird-drop": {
        "title": "Bird droppings",
        "severity": "medium",
        "advice": (
            "Droppings shade cells and can create hot spots. Soak and wipe them off "
            "gently; consider bird spikes or mesh if it keeps happening."
        ),
    },
    "Snow-Covered": {
        "title": "Snow cover",
        "severity": "medium",
        "advice": (
            "Snow blocks sunlight. Let it slide off or clear it with a soft roof "
            "rake; never use hot water or sharp tools."
        ),
    },
    "Electrical-damage": {
        "title": "Possible electrical damage",
        "severity": "high",
        "advice": (
            "Burn marks or discoloured cells can mean hot spots or failed bypass "
            "diodes. Switch off the system and call a qualified technician."
        ),
    },
    "Physical-Damage": {
        "title": "Possible physical damage",
        "severity": "high",
        "advice": (
            "Cracked glass lets moisture in and can be a shock risk. Do not touch "
            "or wash the panel; ask your installer about a warranty claim."
        ),
    },
}


class BadImage(ValueError):
    """The upload is not a usable photo (wrong type, broken, too big or tiny)."""


@lru_cache(maxsize=1)
def load_meta() -> dict[str, Any]:
    return json.loads(META_PATH.read_text())


@lru_cache(maxsize=1)
def load_session() -> ort.InferenceSession:
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1  # small server: one thread, less memory
    options.inter_op_num_threads = 1
    options.enable_cpu_mem_arena = False
    return ort.InferenceSession(
        str(MODEL_PATH), sess_options=options, providers=["CPUExecutionProvider"]
    )


def read_image(data: bytes) -> Image.Image:
    """Decode an upload safely: check type and size before using the pixels."""
    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = probe.format
            width, height = probe.size
            if fmt not in ALLOWED_FORMATS:
                raise BadImage("Please upload a JPG, PNG or WEBP photo.")
            if width * height > MAX_PIXELS:
                raise BadImage("This image is too large. Please use a normal photo.")
            if min(width, height) < MIN_SIDE:
                raise BadImage("This image is too small to check.")
            probe.verify()  # detects truncated or corrupted files
        image = Image.open(io.BytesIO(data))  # verify() leaves the file unusable
        image = ImageOps.exif_transpose(image)  # phone photos: apply rotation
        return image.convert("RGB")
    except BadImage:
        raise
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        raise BadImage("Could not read this file as an image.") from None


def preprocess(image: Image.Image, meta: dict[str, Any]) -> np.ndarray:
    size = meta["image_size"]
    resized = image.resize((size, size), Image.Resampling.BILINEAR)
    x = np.asarray(resized, dtype=np.float32) / 255.0
    x = (x - np.array(meta["mean"], dtype=np.float32)) / np.array(
        meta["std"], dtype=np.float32
    )
    return x.transpose(2, 0, 1)[None]  # HWC -> NCHW (batch of 1)


def softmax(logits: np.ndarray) -> np.ndarray:
    shifted = np.exp(logits - logits.max())
    return shifted / shifted.sum()


def diagnose(data: bytes) -> dict[str, Any]:
    """Photo bytes -> predicted condition, confidence, advice and all scores."""
    meta = load_meta()
    x = preprocess(read_image(data), meta)
    logits = load_session().run(None, {"image": x})[0][0]
    probs = softmax(logits)
    order = np.argsort(probs)[::-1]
    label = meta["labels"][order[0]]
    confidence = float(probs[order[0]])
    return {
        "label": label,
        "confidence": round(confidence, 4),
        "confident": confidence >= LOW_CONFIDENCE,
        **ADVICE[label],
        "scores": [
            {"label": meta["labels"][i], "probability": round(float(probs[i]), 4)}
            for i in order
        ],
    }


def model_card() -> dict[str, Any]:
    """What the website shows about the model: data, metrics, limits."""
    meta = load_meta()
    return {
        "arch": meta["arch"],
        "labels": meta["labels"],
        "image_size": meta["image_size"],
        "trained_at": meta["trained_at"],
        "dataset": meta["dataset"],
        "test": meta["test"],
        "validation": {
            "accuracy": meta["validation"]["accuracy"],
            "macro_f1": meta["validation"]["macro_f1"],
        },
        "onnx_size_mb": meta["onnx"]["size_mb"],
        "low_confidence_threshold": LOW_CONFIDENCE,
    }
