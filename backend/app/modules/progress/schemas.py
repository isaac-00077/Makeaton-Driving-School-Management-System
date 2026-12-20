from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.app.core.constants import VehicleType
from backend.app.core.validators import clean_optional_str
from backend.app.modules.progress.models import (
    ReadinessStatus,
    TrainingAttendanceStatus,
    TrainingCompletionStatus,
    TrainingSessionType,
)


class SkillResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    description: str | None = None
    vehicle_type: VehicleType
    sort_order: int
    is_active: bool


class SkillRatingInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    skill_id: UUID
    rating: int = Field(ge=1, le=5)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("notes", mode="before")
    @classmethod
    def strip_notes(cls, value: object) -> object:
        return clean_optional_str(value) if isinstance(value, str) else value


class SkillRatingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    skill_id: UUID
    skill_code: str
    skill_name: str
    rating: int
    notes: str | None = None


class AssessmentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assessment_date: date | None = None
    overall_rating: int = Field(ge=1, le=5)
    observations: str | None = Field(default=None, max_length=2000)
    mistakes_and_improvements: str | None = Field(default=None, max_length=2000)
    next_lesson_recommendations: str | None = Field(default=None, max_length=2000)
    safety_concerns: str | None = Field(default=None, max_length=2000)
    skill_ratings: list[SkillRatingInput] = Field(default_factory=list)

    @field_validator(
        "observations",
        "mistakes_and_improvements",
        "next_lesson_recommendations",
        "safety_concerns",
        mode="before",
    )
    @classmethod
    def strip_text(cls, value: object) -> object:
        return clean_optional_str(value) if isinstance(value, str) else value


class AssessmentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assessment_date: date | None = None
    overall_rating: int | None = Field(default=None, ge=1, le=5)
    observations: str | None = Field(default=None, max_length=2000)
    mistakes_and_improvements: str | None = Field(default=None, max_length=2000)
    next_lesson_recommendations: str | None = Field(default=None, max_length=2000)
    safety_concerns: str | None = Field(default=None, max_length=2000)
    skill_ratings: list[SkillRatingInput] | None = None

    @field_validator(
        "observations",
        "mistakes_and_improvements",
        "next_lesson_recommendations",
        "safety_concerns",
        mode="before",
    )
    @classmethod
    def strip_text(cls, value: object) -> object:
        return clean_optional_str(value) if isinstance(value, str) else value


class AssessmentResponse(BaseModel):
    id: UUID
    lesson_id: UUID
    enrollment_id: UUID
    learner_id: UUID
    instructor_id: UUID
    instructor_name: str | None = None
    assessment_date: date
    overall_rating: int
    observations: str | None = None
    mistakes_and_improvements: str | None = None
    next_lesson_recommendations: str | None = None
    safety_concerns: str | None = None
    created_by_user_id: UUID
    created_at: datetime
    updated_at: datetime
    skill_ratings: list[SkillRatingResponse] = Field(default_factory=list)


class ReadinessCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assessed_by_instructor_id: UUID
    assessment_date: date | None = None
    readiness_status: ReadinessStatus
    reason: str = Field(min_length=2, max_length=2000)
    recommended_additional_lessons: int = Field(default=0, ge=0, le=100)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("reason", "notes", mode="before")
    @classmethod
    def strip_text(cls, value: object) -> object:
        return clean_optional_str(value) if isinstance(value, str) else value


class ReadinessResponse(BaseModel):
    id: UUID
    enrollment_id: UUID
    assessed_by_instructor_id: UUID
    instructor_name: str | None = None
    assessment_date: date
    readiness_status: ReadinessStatus
    reason: str
    recommended_additional_lessons: int
    notes: str | None = None
    recorded_by_user_id: UUID
    assessed_at: datetime


class TrainingSessionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session_type: TrainingSessionType
    session_date: date
    duration_minutes: int = Field(gt=0, le=480)
    instructor_id: UUID | None = None
    attendance_status: TrainingAttendanceStatus = TrainingAttendanceStatus.PENDING
    completion_status: TrainingCompletionStatus = TrainingCompletionStatus.SCHEDULED
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("notes", mode="before")
    @classmethod
    def strip_notes(cls, value: object) -> object:
        return clean_optional_str(value) if isinstance(value, str) else value


class TrainingSessionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session_date: date | None = None
    duration_minutes: int | None = Field(default=None, gt=0, le=480)
    instructor_id: UUID | None = None
    attendance_status: TrainingAttendanceStatus | None = None
    completion_status: TrainingCompletionStatus | None = None
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("notes", mode="before")
    @classmethod
    def strip_notes(cls, value: object) -> object:
        return clean_optional_str(value) if isinstance(value, str) else value


class TrainingSessionResponse(BaseModel):
    id: UUID
    enrollment_id: UUID
    session_type: TrainingSessionType
    session_date: date
    duration_minutes: int
    instructor_id: UUID | None = None
    instructor_name: str | None = None
    attendance_status: TrainingAttendanceStatus
    completion_status: TrainingCompletionStatus
    notes: str | None = None
    recorded_by_user_id: UUID
    created_at: datetime
    updated_at: datetime


class LatestSkillProgress(BaseModel):
    skill_id: UUID
    skill_code: str
    skill_name: str
    latest_rating: int
    previous_rating: int | None = None
    last_assessed_date: date
    needs_practice: bool
    history: list[dict]


class EnrollmentProgressResponse(BaseModel):
    enrollment_id: UUID
    learner_id: UUID
    learner_name: str
    course_id: UUID
    course_name: str
    vehicle_type: VehicleType
    total_allocated_lessons: int
    completed_practical_lessons: int
    scheduled_lessons: int
    cancelled_lessons: int
    cancelled_late_lessons: int
    no_show_lessons: int
    consumed_credits: int
    remaining_credits: int
    reserved_credits: int
    available_credits: int
    simulator_sessions_entitled: int
    simulator_sessions_completed: int
    theory_sessions_completed: int
    latest_readiness: ReadinessResponse | None = None
    suggested_readiness_indicator: str
    latest_skills: list[LatestSkillProgress]
    skills_requiring_practice: list[LatestSkillProgress]
    assessments: list[AssessmentResponse]
