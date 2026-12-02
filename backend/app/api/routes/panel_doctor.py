"""Panel Doctor: upload a solar panel photo, get its condition (computer vision)."""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.core.rate_limit import limit_image
from app.ml.panel_doctor import BadImage, diagnose, model_card

router = APIRouter(prefix="/api/panel-doctor", tags=["Panel Doctor"])

MAX_BYTES = 5 * 1024 * 1024  # 5 MB
NOT_READY = "Panel Doctor model is not available."


@router.get("/model")
def model() -> dict[str, Any]:
    """Model card: dataset, test metrics, confusion matrix."""
    try:
        return model_card()
    except FileNotFoundError:
        raise HTTPException(503, NOT_READY) from None


@router.post("/check", dependencies=[Depends(limit_image)])
async def check(file: UploadFile) -> dict[str, Any]:
    """Upload a photo (JPG/PNG/WEBP, max 5 MB) of one solar panel."""
    data = await file.read(MAX_BYTES + 1)  # never read more than the limit
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File is over 5 MB.")
    try:
        return await run_in_threadpool(diagnose, data)
    except BadImage as error:
        raise HTTPException(400, str(error)) from None
    except FileNotFoundError:
        raise HTTPException(503, NOT_READY) from None
