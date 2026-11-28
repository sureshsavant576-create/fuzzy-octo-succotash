from typing import Literal

from pydantic import BaseModel, Field, ConfigDict, model_validator


ChartType = Literal["bar", "line"]
Domain = Literal["demand", "inventory", "service", "click"]
QuestionType = Literal["highest", "difference", "trend"]


class GenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    chart_type: ChartType = "bar"
    domain: Domain = "demand"
    question_type: QuestionType | None = None
    difficulty: Literal["easy", "medium"] = "easy"
    item_count: int = Field(default=5, ge=3, le=8)
    seed: int | None = Field(default=None, ge=0, le=4_294_967_295)

    @model_validator(mode="after")
    def validate_click_chart(self):
        if self.domain == "click" and (self.chart_type != "bar" or self.question_type == "trend"):
            raise ValueError("Click repository tasks use bar charts with maximum or difference questions.")
        return self


class EvaluateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answer: str = Field(min_length=1, max_length=1000)


class EvaluationRunRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: Literal["live", "mock"] = "mock"
    task_ids: list[str] = Field(min_length=1, max_length=50)
    model_ids: list[str] = Field(default_factory=list, max_length=10)
    confirm_usage: bool = False
    max_calls: int = Field(default=20, ge=1, le=500)
    max_cost_usd: float | None = Field(default=None, ge=0)
