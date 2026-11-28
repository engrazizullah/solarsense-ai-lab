"""Ask Solar: question in, grounded answer with sources out."""

import logging
from functools import partial

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rate_limit import limit_ask
from app.db.session import get_session
from app.schemas.ask import AskRequest, AskResponse
from app.services.embeddings import get_embedder
from app.services.rag import (
    LLM,
    LLMError,
    Retriever,
    answer_question,
    groq_chat,
    retrieve,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/ask", tags=["Ask Solar"])


def get_retriever(session: Session = Depends(get_session)) -> Retriever:
    return partial(retrieve, session, get_embedder())


def get_llm() -> LLM:
    settings = get_settings()
    return partial(groq_chat, api_key=settings.groq_api_key, model=settings.groq_model)


@router.post("", response_model=AskResponse, dependencies=[Depends(limit_ask)])
def ask(
    body: AskRequest,
    retriever: Retriever = Depends(get_retriever),
    llm: LLM = Depends(get_llm),
) -> AskResponse:
    try:
        result = answer_question(body.question.strip(), retriever, llm)
    except (LLMError, SQLAlchemyError):
        logger.exception("Ask Solar failed")  # details only in the server log
        raise HTTPException(
            503, "Ask Solar is not available right now. Please try again later."
        ) from None
    return AskResponse.from_result(result)
