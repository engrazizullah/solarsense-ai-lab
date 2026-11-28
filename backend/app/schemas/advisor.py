from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

from app.agent.graph import AdvisorResult


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class AdvisorRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def last_message_is_from_user(self) -> "AdvisorRequest":
        if self.messages[-1].role != "user":
            raise ValueError("The last message must come from the user.")
        return self


class StepOut(BaseModel):
    tool: str
    args: dict[str, Any]
    result: str


class AdvisorResponse(BaseModel):
    answer: str
    steps: list[StepOut]

    @classmethod
    def from_result(cls, result: AdvisorResult) -> "AdvisorResponse":
        return cls(
            answer=result.answer,
            steps=[
                StepOut(tool=s.tool, args=s.args, result=s.result) for s in result.steps
            ],
        )
