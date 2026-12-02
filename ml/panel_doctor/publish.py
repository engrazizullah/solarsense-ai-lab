"""Copy a trained model into the backend, which serves it with onnxruntime.

Run from ml/panel_doctor/ after comparing runs in MLflow:

    uv run python publish.py mobilenet_v3_small
"""

import json
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TARGET = HERE.parents[1] / "backend" / "app" / "ml" / "artifacts"


def main() -> None:
    arch = sys.argv[1] if len(sys.argv) > 1 else "mobilenet_v3_small"
    source = HERE / "outputs" / arch
    meta = json.loads((source / "panel_doctor.json").read_text())
    if meta["onnx"]["agreement"] < 1.0:
        sys.exit("ONNX and PyTorch disagree on some test images: not publishing.")
    for name in ("panel_doctor.onnx", "panel_doctor.json"):
        shutil.copy2(source / name, TARGET / name)
    print(
        f"Published {arch}: test accuracy {meta['test']['accuracy']}, "
        f"macro-F1 {meta['test']['macro_f1']}, {meta['onnx']['size_mb']} MB -> {TARGET}"
    )


if __name__ == "__main__":
    main()
