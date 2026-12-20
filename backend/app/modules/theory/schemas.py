from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.app.modules.theory.models import (
    AttemptStatus,
    QuestionDifficulty,
    TheoryCategory,
    TheoryVehicleApplicability,
)


class QuestionOptionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    option_text: str = Field(min_length=1, max_length=300)
    is_correct: bool = False


class QuestionOptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    option_text: str
    is_correct: bool
    sort_order: int


class TheoryQuestionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question_code: str | None = Field(default=None, max_length=50)
    question_text: str = Field(min_length=5, max_length=2000)
    category: TheoryCategory
    vehicle_applicability: TheoryVehicleApplicability = TheoryVehicleApplicability.BOTH
    difficulty: QuestionDifficulty = QuestionDifficulty.EASY
    explanation: str = Field(min_length=5, max_length=2000)
    sign_svg_key: str | None = Field(default=None, max_length=60)
    is_active: bool = True
    options: list[QuestionOptionInput] = Field(min_length=2, max_length=6)

    @model_validator(mode="after")
    def exactly_one_correct(self) -> "TheoryQuestionCreate":
        correct_count = sum(1 for opt in self.options if opt.is_correct)
        if correct_count != 1:
            raise ValueError("Each multiple-choice question must have exactly one correct option.")
        return self


class TheoryQuestionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question_text: str | None = Field(default=None, min_length=5, max_length=2000)
    category: TheoryCategory | None = None
    vehicle_applicability: TheoryVehicleApplicability | None = None
    difficulty: QuestionDifficulty | None = None
    explanation: str | None = Field(default=None, min_length=5, max_length=2000)
    sign_svg_key: str | None = Field(default=None, max_length=60)
    is_active: bool | None = None
    options: list[QuestionOptionInput] | None = Field(default=None, min_length=2, max_length=6)

    @model_validator(mode="after")
    def validate_options(self) -> "TheoryQuestionUpdate":
        if self.options is not None:
            correct_count = sum(1 for opt in self.options if opt.is_correct)
            if correct_count != 1:
                raise ValueError("Each multiple-choice question must have exactly one correct option.")
        return self


class TheoryQuestionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    question_code: str | None = None
    question_text: str
    category: TheoryCategory
    vehicle_applicability: TheoryVehicleApplicability
    difficulty: QuestionDifficulty
    explanation: str
    sign_svg_key: str | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    options: list[QuestionOptionResponse] = Field(default_factory=list)


class MockTestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=2, max_length=50)
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    vehicle_applicability: TheoryVehicleApplicability = TheoryVehicleApplicability.BOTH
    question_count: int = Field(default=15, ge=1, le=100)
    duration_minutes: int = Field(default=15, ge=1, le=180)
    pass_percentage: Decimal = Field(default=Decimal("60.00"), gt=0, le=100)
    is_active: bool = True


class MockTestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    description: str | None = None
    vehicle_applicability: TheoryVehicleApplicability
    question_count: int
    duration_minutes: int
    pass_percentage: Decimal
    is_active: bool
    created_at: datetime


class AttemptStartRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mock_test_id: UUID
    learner_id: UUID | None = None
    enrollment_id: UUID | None = None


class AttemptAnswerItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    attempt_question_id: UUID
    selected_option_id: str | None = None


class AttemptAnswersUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answers: list[AttemptAnswerItem]


class AttemptQuestionPublic(BaseModel):
    """Question view DURING an active attempt — NEVER includes correct_option_id or explanation."""

    id: UUID
    question_order: int
    question_text: str
    category: str
    sign_svg_key: str | None = None
    options: list[dict]
    selected_option_id: str | None = None


class AttemptQuestionResult(BaseModel):
    """Question view AFTER submission — includes correct answer and explanation."""

    id: UUID
    question_order: int
    question_text: str
    category: str
    sign_svg_key: str | None = None
    options: list[dict]
    selected_option_id: str | None = None
    correct_option_id: str
    is_correct: bool
    explanation: str


class AttemptActiveResponse(BaseModel):
    id: UUID
    mock_test_id: UUID
    test_name: str
    learner_id: UUID
    enrollment_id: UUID | None = None
    status: AttemptStatus
    total_questions: int
    duration_minutes: int
    pass_percentage: Decimal
    started_at: datetime
    expires_at: datetime
    questions: list[AttemptQuestionPublic]


class AttemptResultResponse(BaseModel):
    id: UUID
    mock_test_id: UUID
    test_name: str
    learner_id: UUID
    enrollment_id: UUID | None = None
    status: AttemptStatus
    total_questions: int
    duration_minutes: int
    pass_percentage: Decimal
    started_at: datetime
    expires_at: datetime
    submitted_at: datetime | None = None
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    score_percentage: Decimal
    passed: bool
    questions: list[AttemptQuestionResult]


class AttemptSummaryResponse(BaseModel):
    id: UUID
    mock_test_id: UUID
    test_name: str
    learner_id: UUID
    learner_name: str | None = None
    enrollment_id: UUID | None = None
    status: AttemptStatus
    total_questions: int
    pass_percentage: Decimal
    started_at: datetime
    expires_at: datetime
    submitted_at: datetime | None = None
    correct_count: int | None = None
    score_percentage: Decimal | None = None
    passed: bool | None = None
