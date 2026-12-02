"""Panel Doctor: safe image decoding, ONNX inference and the API."""

import io
import subprocess
import sys

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core import rate_limit
from app.main import app
from app.ml.panel_doctor import ADVICE, BadImage, diagnose, load_meta, read_image

client = TestClient(app)
URL = "/api/panel-doctor/check"


def photo(fmt: str = "JPEG", size: tuple[int, int] = (320, 240)) -> bytes:
    rng = np.random.default_rng(0)
    pixels = rng.integers(0, 255, (size[1], size[0], 3), dtype=np.uint8)
    buffer = io.BytesIO()
    Image.fromarray(pixels).save(buffer, format=fmt)
    return buffer.getvalue()


@pytest.fixture(autouse=True)
def fresh_limits():
    rate_limit.image_limiter.hits.clear()
    rate_limit.image_global_limiter.hits.clear()


def test_every_label_has_advice():
    assert set(load_meta()["labels"]) == set(ADVICE)


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_diagnose_returns_a_probability_for_every_class(fmt):
    result = diagnose(photo(fmt))
    probs = [s["probability"] for s in result["scores"]]
    assert len(probs) == 6
    assert sum(probs) == pytest.approx(1.0, abs=1e-3)
    assert probs == sorted(probs, reverse=True)
    assert result["label"] == result["scores"][0]["label"]
    assert result["severity"] in {"ok", "medium", "high"}


def test_non_image_is_rejected():
    with pytest.raises(BadImage):
        read_image(b"this is not a picture")


def test_gif_is_rejected():
    with pytest.raises(BadImage, match="JPG, PNG or WEBP"):
        read_image(photo("GIF"))


def test_truncated_photo_is_rejected():
    data = photo()
    with pytest.raises(BadImage):
        read_image(data[: len(data) // 2])


@pytest.mark.filterwarnings("ignore::PIL.Image.DecompressionBombWarning")
def test_decompression_bomb_is_rejected_before_decoding():
    # 10,000 x 10,000 pixels but only a few KB on disk
    buffer = io.BytesIO()
    Image.new("1", (10_000, 10_000)).save(buffer, format="PNG")
    assert len(buffer.getvalue()) < 100_000
    with pytest.raises(BadImage, match="too large"):
        read_image(buffer.getvalue())


def test_api_checks_a_photo():
    response = client.post(URL, files={"file": ("panel.jpg", photo(), "image/jpeg")})
    assert response.status_code == 200
    assert response.json()["label"] in ADVICE


def test_api_rejects_bad_file_with_generic_message():
    response = client.post(URL, files={"file": ("x.jpg", b"\x00" * 50, "image/jpeg")})
    assert response.status_code == 400
    assert "Traceback" not in response.text


def test_api_rejects_file_over_5mb():
    big = b"\xff" * (5 * 1024 * 1024 + 10)
    response = client.post(URL, files={"file": ("big.jpg", big, "image/jpeg")})
    assert response.status_code == 413


def test_model_card_has_metrics_and_attribution():
    card = client.get("/api/panel-doctor/model").json()
    assert card["dataset"]["license"] == "CC BY 4.0"
    assert 0 < card["test"]["macro_f1"] <= 1
    assert len(card["test"]["confusion_matrix"]) == 6


def test_rate_limit_applies():
    for _ in range(10):
        client.post(URL, files={"file": ("p.jpg", photo(), "image/jpeg")})
    response = client.post(URL, files={"file": ("p.jpg", photo(), "image/jpeg")})
    assert response.status_code == 429


def test_api_does_not_import_torch():
    # Serving must stay small: onnxruntime only, never PyTorch.
    code = "import sys, app.main; sys.exit(1 if 'torch' in sys.modules else 0)"
    env = {"DATABASE_URL": "postgresql+psycopg://u:p@localhost/db", "PATH": ""}
    result = subprocess.run([sys.executable, "-c", code], env=env, capture_output=True)
    assert result.returncode == 0, result.stderr.decode()[-500:]
