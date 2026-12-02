"""Panel Doctor: fine-tune a pretrained CNN to recognise solar panel conditions.

Run from ml/panel_doctor/ (training happens on your Mac's GPU via Apple "mps"):

    uv run python train.py --data ../../data/panels --arch mobilenet_v3_small
    uv run python train.py --data ../../data/panels --arch mobilenet_v3_large
    uv run mlflow ui --backend-store-uri sqlite:///mlflow.db   # compare the runs

Each run writes outputs/<arch>/ (ONNX model + metrics). publish.py copies the
chosen one into the backend, which serves it with onnxruntime (no PyTorch).
"""

import argparse
import copy
import json
import random
import re
import time
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

import mlflow
import numpy as np
import onnxruntime as ort
import torch
from PIL import Image
from torch import nn
from torch.utils.data import DataLoader
from torchvision import datasets, models, transforms

HERE = Path(__file__).resolve().parent
IMAGE_SIZE = 224
# The pretrained backbones learned on ImageNet photos normalised with these values,
# so our photos must be normalised the same way.
MEAN = [0.485, 0.456, 0.406]
STD = [0.229, 0.224, 0.225]
DATASET = {
    "name": "solar panel classification (Roboflow Universe, v1)",
    "url": "https://universe.roboflow.com/solar-panel-wtfa8/solar-panel-classification-xembb",
    "license": "CC BY 4.0",
}


# ---------------------------------------------------------------- data
def pick_device() -> torch.device:
    if torch.backends.mps.is_available():
        return torch.device("mps")  # Apple Silicon GPU
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


def eval_transform() -> transforms.Compose:
    # Exactly what the backend does with NumPy: resize, scale to 0-1, normalise.
    return transforms.Compose(
        [
            transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
            transforms.ToTensor(),
            transforms.Normalize(MEAN, STD),
        ]
    )


def train_transform() -> transforms.Compose:
    # Random changes so the model learns the panel, not one exact photo.
    # Colour changes are mild on purpose: dust *is* a colour change.
    return transforms.Compose(
        [
            transforms.RandomResizedCrop(IMAGE_SIZE, scale=(0.6, 1.0)),
            transforms.RandomHorizontalFlip(),
            transforms.RandomVerticalFlip(),
            transforms.ColorJitter(brightness=0.15, contrast=0.15),
            transforms.ToTensor(),
            transforms.Normalize(MEAN, STD),
        ]
    )


def source_name(path: str) -> str:
    """Roboflow names copies 'photo_jpg.rf.<hash>.jpg'; drop the copy id."""
    return re.sub(r"\.rf\.[0-9a-fA-F]+", "", Path(path).name)


def drop_leaked(train: datasets.ImageFolder, other: datasets.ImageFolder) -> int:
    """Remove images whose original photo is also in train (data leakage)."""
    seen = {source_name(p) for p, _ in train.samples}
    keep = [(p, t) for p, t in other.samples if source_name(p) not in seen]
    dropped = len(other.samples) - len(keep)
    other.samples = other.imgs = keep
    other.targets = [t for _, t in keep]
    return dropped


def numpy_preprocess(path: str) -> np.ndarray:
    """The serving version of eval_transform (no torch). Must give the same numbers."""
    image = (
        Image.open(path)
        .convert("RGB")
        .resize((IMAGE_SIZE, IMAGE_SIZE), Image.Resampling.BILINEAR)
    )
    x = np.asarray(image, dtype=np.float32) / 255.0
    x = (x - np.array(MEAN, dtype=np.float32)) / np.array(STD, dtype=np.float32)
    return x.transpose(2, 0, 1)[None]  # HWC -> NCHW


# ---------------------------------------------------------------- model
def build_model(arch: str, num_classes: int, pretrained: bool) -> nn.Module:
    """Transfer learning: keep the pretrained features, replace the last layer."""
    if arch == "mobilenet_v3_small":
        weights = (
            models.MobileNet_V3_Small_Weights.IMAGENET1K_V1 if pretrained else None
        )
        model = models.mobilenet_v3_small(weights=weights)
    elif arch == "mobilenet_v3_large":
        weights = (
            models.MobileNet_V3_Large_Weights.IMAGENET1K_V2 if pretrained else None
        )
        model = models.mobilenet_v3_large(weights=weights)
    else:
        raise ValueError(f"Unknown arch {arch}")
    last = model.classifier[-1]
    model.classifier[-1] = nn.Linear(last.in_features, num_classes)
    return model


def set_backbone_trainable(model: nn.Module, trainable: bool) -> None:
    for p in model.features.parameters():
        p.requires_grad = trainable


# ---------------------------------------------------------------- training
def run_epoch(model, loader, loss_fn, device, optimizer=None) -> tuple[float, float]:
    training = optimizer is not None
    model.train(training)
    total_loss, correct, seen = 0.0, 0, 0
    with torch.set_grad_enabled(training):
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            logits = model(x)
            loss = loss_fn(logits, y)
            if training:
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
            total_loss += loss.item() * len(y)
            correct += (logits.argmax(1) == y).sum().item()
            seen += len(y)
    return total_loss / seen, correct / seen


@torch.no_grad()
def predict(model, loader, device) -> tuple[np.ndarray, np.ndarray]:
    model.eval()
    y_true, y_prob = [], []
    for x, y in loader:
        y_prob.append(torch.softmax(model(x.to(device)), 1).cpu().numpy())
        y_true.append(y.numpy())
    return np.concatenate(y_true), np.concatenate(y_prob)


def classification_report(y_true, y_pred, labels: list[str]) -> dict:
    """Accuracy, macro-F1, per-class precision/recall and the confusion matrix."""
    k = len(labels)
    cm = np.zeros((k, k), dtype=int)
    for t, p in zip(y_true, y_pred):
        cm[t, p] += 1
    per_class = {}
    f1s = []
    for i, name in enumerate(labels):
        tp = cm[i, i]
        precision = tp / cm[:, i].sum() if cm[:, i].sum() else 0.0
        recall = tp / cm[i].sum() if cm[i].sum() else 0.0
        f1 = (
            2 * precision * recall / (precision + recall) if precision + recall else 0.0
        )
        f1s.append(f1)
        per_class[name] = {
            "precision": round(float(precision), 3),
            "recall": round(float(recall), 3),
            "f1": round(float(f1), 3),
            "support": int(cm[i].sum()),
        }
    return {
        "accuracy": round(float(np.trace(cm) / cm.sum()), 4),
        "macro_f1": round(float(np.mean(f1s)), 4),
        "per_class": per_class,
        "confusion_matrix": cm.tolist(),
    }


# ---------------------------------------------------------------- export
def export_onnx(model, path: Path) -> None:
    model = copy.deepcopy(model).eval().cpu()
    dummy = torch.randn(1, 3, IMAGE_SIZE, IMAGE_SIZE)
    torch.onnx.export(
        model,
        (dummy,),
        str(path),
        input_names=["image"],
        output_names=["logits"],
        dynamo=True,
        external_data=False,  # one self-contained file
    )


def onnx_parity(model, onnx_path: Path, test_set, device) -> dict:
    """Same predictions from PyTorch and from ONNX + NumPy preprocessing?"""
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    model.eval()
    agree, max_prob_diff, max_input_diff = 0, 0.0, 0.0
    tf = eval_transform()
    for path, _ in test_set.samples:
        x_torch = tf(Image.open(path).convert("RGB"))[None]
        x_np = numpy_preprocess(path)
        max_input_diff = max(
            max_input_diff, float(np.abs(x_torch.numpy() - x_np).max())
        )
        with torch.no_grad():
            p_torch = torch.softmax(model(x_torch.to(device)), 1).cpu().numpy()
        logits = session.run(None, {"image": x_np})[0]
        p_onnx = np.exp(logits - logits.max()) / np.exp(logits - logits.max()).sum()
        agree += int(p_torch.argmax() == p_onnx.argmax())
        max_prob_diff = max(max_prob_diff, float(np.abs(p_torch - p_onnx).max()))
    return {
        "agreement": round(agree / len(test_set.samples), 4),
        "max_prob_diff": round(max_prob_diff, 6),
        "max_preprocess_diff": round(max_input_diff, 6),
    }


# ---------------------------------------------------------------- main
def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--data", type=Path, required=True, help="folder with train/valid/test"
    )
    parser.add_argument(
        "--arch",
        default="mobilenet_v3_small",
        choices=["mobilenet_v3_small", "mobilenet_v3_large"],
    )
    parser.add_argument("--head-epochs", type=int, default=3)
    parser.add_argument("--finetune-epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--patience", type=int, default=4)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--no-pretrained", action="store_true", help="smoke tests only")
    args = parser.parse_args()

    random.seed(42)
    np.random.seed(42)
    torch.manual_seed(42)
    device = pick_device()
    print(f"Device: {device}")

    train_set = datasets.ImageFolder(args.data / "train", train_transform())
    valid_set = datasets.ImageFolder(args.data / "valid", eval_transform())
    test_set = datasets.ImageFolder(args.data / "test", eval_transform())
    labels = train_set.classes
    assert valid_set.classes == labels == test_set.classes, "class folders differ"
    leaked = {
        "valid": drop_leaked(train_set, valid_set),
        "test": drop_leaked(train_set, test_set),
    }
    print(f"Classes: {labels}")
    print(f"Leaked images removed from valid/test: {leaked}")

    counts = Counter(train_set.targets)
    # Rare classes get a bigger weight so the model cannot ignore them.
    weights = torch.tensor(
        [len(train_set) / (len(labels) * counts[i]) for i in range(len(labels))],
        dtype=torch.float32,
    )
    loss_fn = nn.CrossEntropyLoss(weight=weights.to(device), label_smoothing=0.1)

    loader_kw = {"batch_size": args.batch_size, "num_workers": args.workers}
    train_loader = DataLoader(train_set, shuffle=True, **loader_kw)
    valid_loader = DataLoader(valid_set, **loader_kw)
    test_loader = DataLoader(test_set, **loader_kw)

    model = build_model(args.arch, len(labels), pretrained=not args.no_pretrained).to(
        device
    )

    mlflow.set_tracking_uri(f"sqlite:///{HERE / 'mlflow.db'}")
    mlflow.set_experiment("panel-doctor")
    out_dir = HERE / "outputs" / args.arch
    out_dir.mkdir(parents=True, exist_ok=True)

    with mlflow.start_run(run_name=args.arch):
        mlflow.log_params(
            {
                **{k: v for k, v in vars(args).items() if k != "data"},
                "device": str(device),
                "image_size": IMAGE_SIZE,
                "train_images": len(train_set),
                "valid_images": len(valid_set),
                "test_images": len(test_set),
                "leaked_valid": leaked["valid"],
                "leaked_test": leaked["test"],
            }
        )

        # Phase 1: train only the new last layer (the backbone stays frozen).
        # Phase 2: unfreeze everything and fine-tune gently with a small learning rate.
        phases = [
            ("head", args.head_epochs, False, 1e-3),
            ("finetune", args.finetune_epochs, True, 1e-4),
        ]
        best_f1, best_state, epoch_no, bad_epochs = -1.0, None, 0, 0
        start = time.time()
        for phase, n_epochs, backbone, lr in phases:
            set_backbone_trainable(model, backbone)
            params = [p for p in model.parameters() if p.requires_grad]
            optimizer = torch.optim.AdamW(params, lr=lr, weight_decay=1e-4)
            scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
                optimizer, max(n_epochs, 1)
            )
            bad_epochs = 0
            for _ in range(n_epochs):
                epoch_no += 1
                train_loss, train_acc = run_epoch(
                    model, train_loader, loss_fn, device, optimizer
                )
                val_loss, _ = run_epoch(model, valid_loader, loss_fn, device)
                y_true, y_prob = predict(model, valid_loader, device)
                val = classification_report(y_true, y_prob.argmax(1), labels)
                scheduler.step()
                mlflow.log_metrics(
                    {
                        "train_loss": train_loss,
                        "train_acc": train_acc,
                        "val_loss": val_loss,
                        "val_acc": val["accuracy"],
                        "val_macro_f1": val["macro_f1"],
                    },
                    step=epoch_no,
                )
                print(
                    f"[{phase:8}] epoch {epoch_no:2}  train loss {train_loss:.3f} "
                    f"acc {train_acc:.3f}  |  val loss {val_loss:.3f} "
                    f"acc {val['accuracy']:.3f} macro-F1 {val['macro_f1']:.3f}"
                )
                # Keep the best model by validation macro-F1 (fair to rare classes).
                if val["macro_f1"] > best_f1:
                    best_f1, best_state, bad_epochs = (
                        val["macro_f1"],
                        copy.deepcopy(model.state_dict()),
                        0,
                    )
                else:
                    bad_epochs += 1
                    if phase == "finetune" and bad_epochs >= args.patience:
                        print("Early stopping: validation stopped improving.")
                        break

        model.load_state_dict(best_state)
        minutes = (time.time() - start) / 60

        # The test set is used exactly once, at the very end.
        y_true, y_prob = predict(model, test_loader, device)
        test = classification_report(y_true, y_prob.argmax(1), labels)
        y_vt, y_vp = predict(model, valid_loader, device)
        val = classification_report(y_vt, y_vp.argmax(1), labels)
        mlflow.log_metrics(
            {
                "test_acc": test["accuracy"],
                "test_macro_f1": test["macro_f1"],
                "best_val_macro_f1": val["macro_f1"],
                "train_minutes": round(minutes, 2),
            }
        )

        onnx_path = out_dir / "panel_doctor.onnx"
        export_onnx(model, onnx_path)
        parity = onnx_parity(model, onnx_path, test_set, device)
        size_mb = round(onnx_path.stat().st_size / 1e6, 2)
        mlflow.log_metrics(
            {"onnx_agreement": parity["agreement"], "onnx_size_mb": size_mb}
        )

        meta = {
            "arch": args.arch,
            "labels": labels,
            "image_size": IMAGE_SIZE,
            "mean": MEAN,
            "std": STD,
            "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
            "train_minutes": round(minutes, 1),
            "device": str(device),
            "dataset": {
                **DATASET,
                "train_images": len(train_set),
                "valid_images": len(valid_set),
                "test_images": len(test_set),
                "train_per_class": {labels[i]: counts[i] for i in range(len(labels))},
                "leaked_removed": leaked,
            },
            "validation": val,
            "test": test,
            "onnx": {**parity, "size_mb": size_mb},
        }
        (out_dir / "panel_doctor.json").write_text(json.dumps(meta, indent=2))
        mlflow.log_artifact(str(out_dir / "panel_doctor.json"))

    print(f"\nTest accuracy {test['accuracy']:.3f}  macro-F1 {test['macro_f1']:.3f}")
    for name, m in test["per_class"].items():
        print(
            f"  {name:18} recall {m['recall']:.2f}  "
            f"precision {m['precision']:.2f}  n={m['support']}"
        )
    print(
        f"ONNX: {size_mb} MB, agreement with PyTorch {parity['agreement']:.3f}, "
        f"preprocess diff {parity['max_preprocess_diff']}"
    )
    print(f"Saved to {out_dir}")


if __name__ == "__main__":
    main()
