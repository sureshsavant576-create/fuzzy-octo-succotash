from typing import Annotated, Literal

from pydantic import BaseModel, Field, ConfigDict, StrictInt, field_validator, model_validator


ChartType = Literal["bar", "line"]
Domain = Literal["demand", "inventory", "service", "click"]
QuestionType = Literal["highest", "difference", "trend"]
# Identifiers are short (task ids are 24 hex chars); bound them so a request
# cannot carry arbitrarily large strings into lookups or error messages.
Identifier = Annotated[str, Field(min_length=1, max_length=128)]


class GenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    chart_type: ChartType = "bar"
    domain: Domain = "demand"
    question_type: QuestionType | None = None
    difficulty: Literal["easy", "medium"] = "easy"
    # StrictInt rejects booleans, floats and numeric strings: the seed and
    # item count define the reproducible task, so silent coercion (True -> 1,
    # 1.0 -> 1) would make two different requests claim the same identity.
    item_count: StrictInt = Field(default=5, ge=3, le=8)
    seed: StrictInt | None = Field(default=None, ge=0, le=4_294_967_295)

    @model_validator(mode="after")
    def validate_click_chart(self):
        if self.domain == "click" and (self.chart_type != "bar" or self.question_type == "trend"):
            raise ValueError("Click repository tasks use bar charts with maximum or difference questions.")
        return self


class EvaluateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answer: str = Field(min_length=1, max_length=1000)

    @field_validator("answer")
    @classmethod
    def answer_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Answer must not be blank.")
        return value


class EvaluationRunRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: Literal["live", "mock"] = "mock"
    task_ids: list[Identifier] = Field(min_length=1, max_length=50)
    model_ids: list[Identifier] = Field(default_factory=list, max_length=10)
    confirm_usage: bool = False
    max_calls: StrictInt = Field(default=20, ge=1, le=500)
    # An infinite ceiling is no ceiling; NaN would slip past ge=0 comparisons.
    max_cost_usd: float | None = Field(default=None, ge=0, allow_inf_nan=False)
