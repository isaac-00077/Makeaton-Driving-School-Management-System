import pytest
from pydantic import ValidationError

from backend.app.modules.theory.schemas import (
    AttemptQuestionPublic,
    QuestionOptionInput,
    TheoryQuestionCreate,
)
from backend.scripts.seed_theory import MOCK_TESTS, QUESTIONS


def test_seed_questions_cover_all_categories_and_have_one_correct_option() -> None:
    assert len(QUESTIONS) >= 30
    categories = {q[2] for q in QUESTIONS}
    assert len(categories) == 9
    for q in QUESTIONS:
        code, _text, _cat, _veh, _diff, _svg, explanation, options = q
        correct_count = sum(1 for _, is_correct in options if is_correct)
        assert correct_count == 1, f"Question {code} must have exactly 1 correct option"
        assert len(explanation.strip()) >= 10
    assert len(MOCK_TESTS) >= 2


def test_question_create_requires_exactly_one_correct_option() -> None:
    with pytest.raises(ValidationError):
        TheoryQuestionCreate(
            question_text="What does a red light mean?",
            category="TRAFFIC_SIGNALS",
            explanation="Red means stop before the stop line.",
            options=[
                QuestionOptionInput(option_text="Stop", is_correct=True),
                QuestionOptionInput(option_text="Halt", is_correct=True),
            ],
        )

    with pytest.raises(ValidationError):
        TheoryQuestionCreate(
            question_text="What does a red light mean?",
            category="TRAFFIC_SIGNALS",
            explanation="Red means stop before the stop line.",
            options=[
                QuestionOptionInput(option_text="Stop", is_correct=False),
                QuestionOptionInput(option_text="Go", is_correct=False),
            ],
        )


def test_public_attempt_question_schema_never_exposes_answers() -> None:
    fields = set(AttemptQuestionPublic.model_fields.keys())
    assert "correct_option_id" not in fields
    assert "explanation" not in fields
    assert "is_correct" not in fields
