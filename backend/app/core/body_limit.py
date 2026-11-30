"""Reject over-large request bodies before the server reads them."""

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send


class BodySizeLimit:
    """ASGI middleware for upload routes.

    FastAPI reads the whole multipart body *before* our endpoint runs, so the
    endpoint's own 5 MB check comes too late to stop a huge upload. This checks
    the Content-Length header first and answers 413 without reading the body.
    """

    def __init__(self, app: ASGIApp, max_bytes: int, paths: set[str]) -> None:
        self.app = app
        self.max_bytes = max_bytes
        self.paths = paths

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and scope["path"] in self.paths:
            length = dict(scope["headers"]).get(b"content-length", b"")
            if not length.isdigit():
                await JSONResponse(
                    {"detail": "Upload size is required."}, status_code=411
                )(scope, receive, send)
                return
            if int(length) > self.max_bytes:
                await JSONResponse({"detail": "File is over 5 MB."}, status_code=413)(
                    scope, receive, send
                )
                return
        await self.app(scope, receive, send)
