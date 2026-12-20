from decimal import Decimal
import random
from datetime import timedelta
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from backend.app.core.exceptions import ConflictError, NotFoundError
from backend.app.database import utc_now
from backend.app.modules.enrollments.models import Enrollment
from backend.app.modules.learners.models import Learner
from backend.app.modules.theory.models import (
    AttemptStatus,
    MockTest,
    MockTestAnswer,
    MockTestAttempt,
    MockTestAttemptQuestion,
    TheoryCategory,
    TheoryQuestion,
    TheoryQuestionOption,
    TheoryVehicleApplicability,
)
from backend.app.modules.theory.schemas import (
    AttemptActiveResponse,
    AttemptAnswersUpdate,
    AttemptQuestionPublic,
    AttemptQuestionResult,
    AttemptResultResponse,
    AttemptStartRequest,
    AttemptSummaryResponse,
    MockTestCreate,
    TheoryQuestionCreate,
    TheoryQuestionUpdate,
)


def list_questions(
    db: Session,
    *,
    category: TheoryCategory | None = None,
    vehicle_applicability: TheoryVehicleApplicability | None = None,
    is_active: bool | None = None,
    search: str | None = None,
) -> list[TheoryQuestion]:
    stmt = (
        select(TheoryQuestion)
        .options(selectinload(TheoryQuestion.options))
        .order_by(TheoryQuestion.category.asc(), TheoryQuestion.created_at.desc())
    )
    if category is not None:
        stmt = stmt.where(TheoryQuestion.category == category.value)
    if vehicle_applicability is not None:
        stmt = stmt.where(
            TheoryQuestion.vehicle_applicability.in_([vehicle_applicability.value, "BOTH"])
        )
    if is_active is not None:
        stmt = stmt.where(TheoryQuestion.is_active == is_active)
    if search and search.strip():
        term = f"%{search.strip()}%"
        stmt = stmt.where(TheoryQuestion.question_text.ilike(term))
    return list(db.scalars(stmt).all())


def create_question(db: Session, payload: TheoryQuestionCreate) -> TheoryQuestion:
    if payload.question_code:
        code = payload.question_code.strip().upper()
        if db.scalar(select(TheoryQuestion.id).where(TheoryQuestion.question_code == code)) is not None:
            raise ConflictError(f"Question code '{code}' already exists.")
    else:
        code = None

    q = TheoryQuestion(
        question_code=code,
        question_text=payload.question_text.strip(),
        category=payload.category.value,
        vehicle_applicability=payload.vehicle_applicability.value,
        difficulty=payload.difficulty.value,
        explanation=payload.explanation.strip(),
        sign_svg_key=payload.sign_svg_key,
        is_active=payload.is_active,
    )
    db.add(q)
    db.flush()
    for idx, opt in enumerate(payload.options):
        db.add(
            TheoryQuestionOption(
                question_id=q.id,
                option_text=opt.option_text.strip(),
                is_correct=opt.is_correct,
                sort_order=idx,
            )
        )
    db.commit()
    return db.scalar(
        select(TheoryQuestion).options(selectinload(TheoryQuestion.options)).where(TheoryQuestion.id == q.id)
    )


def update_question(db: Session, question_id: UUID, payload: TheoryQuestionUpdate) -> TheoryQuestion:
    q = db.scalar(
        select(TheoryQuestion).options(selectinload(TheoryQuestion.options)).where(TheoryQuestion.id == question_id)
    )
    if q is None:
        raise NotFoundError("Theory question not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "options" in updates and payload.options is not None:
        q.options.clear()
        db.flush()
        for idx, opt in enumerate(payload.options):
            db.add(
                TheoryQuestionOption(
                    question_id=q.id,
                    option_text=opt.option_text.strip(),
                    is_correct=opt.is_correct,
                    sort_order=idx,
                )
            )
    for field in ("question_text", "category", "vehicle_applicability", "difficulty", "explanation", "sign_svg_key", "is_active"):
        if field in updates:
            val = updates[field]
            if val is None and field != "sign_svg_key":
                raise ConflictError(f"Field '{field}' cannot be null.")
            setattr(q, field, val.value if hasattr(val, "value") else val)

    db.commit()
    return db.scalar(
        select(TheoryQuestion).options(selectinload(TheoryQuestion.options)).where(TheoryQuestion.id == q.id)
    )


def list_mock_tests(db: Session) -> list[MockTest]:
    return list(db.scalars(select(MockTest).order_by(MockTest.is_active.desc(), MockTest.name.asc())).all())


def create_mock_test(db: Session, payload: MockTestCreate) -> MockTest:
    code = payload.code.strip().upper().replace(" ", "_")
    if db.scalar(select(MockTest.id).where(MockTest.code == code)) is not None:
        raise ConflictError(f"Mock test code '{code}' already exists.")
    test = MockTest(
        code=code,
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        vehicle_applicability=payload.vehicle_applicability.value,
        question_count=payload.question_count,
        duration_minutes=payload.duration_minutes,
        pass_percentage=payload.pass_percentage,
        is_active=payload.is_active,
    )
    db.add(test)
    db.commit()
    db.refresh(test)
    return test


def _normalize_options(raw_options: list[dict] | None) -> list[dict]:
    """Ensure every option exposes both `option_text` and `text` for legacy & current clients."""
    normalized: list[dict] = []
    for opt in raw_options or []:
        label = opt.get("option_text") or opt.get("text") or ""
        normalized.append({"id": str(opt.get("id", "")), "option_text": label, "text": label})
    return normalized


def start_attempt(
    db: Session, payload: AttemptStartRequest, started_by_user_id: UUID
) -> AttemptActiveResponse:
    if payload.learner_id is None:
        raise ConflictError("A learner profile is required to start a mock test.")

    mock_test = db.get(MockTest, payload.mock_test_id)
    if mock_test is None:
        raise NotFoundError("Mock test not found.")
    if not mock_test.is_active:
        raise ConflictError("This mock test is inactive.")

    learner = db.get(Learner, payload.learner_id)
    if learner is None:
        raise NotFoundError("Learner not found.")

    if payload.enrollment_id is not None:
        enr = db.get(Enrollment, payload.enrollment_id)
        if enr is None or enr.learner_id != learner.id:
            raise NotFoundError("Enrollment not found for this learner.")

    pool_stmt = (
        select(TheoryQuestion)
        .options(selectinload(TheoryQuestion.options))
        .where(TheoryQuestion.is_active == True)
    )
    if mock_test.vehicle_applicability != "BOTH":
        pool_stmt = pool_stmt.where(
            TheoryQuestion.vehicle_applicability.in_([mock_test.vehicle_applicability, "BOTH"])
        )
    pool = list(db.scalars(pool_stmt).all())
    if len(pool) < mock_test.question_count:
        raise ConflictError(
            f"Not enough active questions ({len(pool)}) to build a {mock_test.question_count}-question test."
        )

    selected = random.sample(pool, mock_test.question_count)
    now = utc_now()
    expires_at = now + timedelta(minutes=mock_test.duration_minutes)

    attempt = MockTestAttempt(
        mock_test_id=mock_test.id,
        learner_id=learner.id,
        enrollment_id=payload.enrollment_id,
        status=AttemptStatus.IN_PROGRESS.value,
        total_questions=mock_test.question_count,
        duration_minutes=mock_test.duration_minutes,
        pass_percentage=mock_test.pass_percentage,
        started_at=now,
        expires_at=expires_at,
        started_by_user_id=started_by_user_id,
    )
    db.add(attempt)
    db.flush()

    for order, q in enumerate(selected, start=1):
        opts = list(q.options)
        random.shuffle(opts)
        correct_opt = next((o for o in opts if o.is_correct), None)
        if correct_opt is None:
            db.rollback()
            raise ConflictError(f"Question '{q.id}' is missing a correct option.")
        db.add(
            MockTestAttemptQuestion(
                attempt_id=attempt.id,
                question_id=q.id,
                question_order=order,
                question_text_snapshot=q.question_text,
                category_snapshot=q.category,
                explanation_snapshot=q.explanation,
                sign_svg_key_snapshot=q.sign_svg_key,
                options_snapshot=[
                    {"id": str(o.id), "option_text": o.option_text, "text": o.option_text}
                    for o in opts
                ],
                correct_option_id_snapshot=str(correct_opt.id),
            )
        )

    db.commit()
    return get_attempt_active(db, attempt.id)


def _load_attempt(db: Session, attempt_id: UUID, lock: bool = False) -> MockTestAttempt:
    stmt = (
        select(MockTestAttempt)
        .options(
            selectinload(MockTestAttempt.attempt_questions),
            selectinload(MockTestAttempt.answers),
        )
        .where(MockTestAttempt.id == attempt_id)
    )
    if lock:
        stmt = stmt.with_for_update()
    attempt = db.scalar(stmt)
    if attempt is None:
        raise NotFoundError("Mock test attempt not found.")
    return attempt


def get_attempt_active(db: Session, attempt_id: UUID) -> AttemptActiveResponse:
    """Return active attempt WITHOUT exposing correct answers or explanations."""
    attempt = _load_attempt(db, attempt_id)
    test = db.get(MockTest, attempt.mock_test_id)
    answer_map = {a.attempt_question_id: a.selected_option_id for a in attempt.answers}

    questions = [
        AttemptQuestionPublic(
            id=aq.id,
            question_order=aq.question_order,
            question_text=aq.question_text_snapshot,
            category=aq.category_snapshot,
            sign_svg_key=aq.sign_svg_key_snapshot,
            options=_normalize_options(aq.options_snapshot),
            selected_option_id=answer_map.get(aq.id),
        )
        for aq in sorted(attempt.attempt_questions, key=lambda r: r.question_order)
    ]
    return AttemptActiveResponse(
        id=attempt.id,
        mock_test_id=attempt.mock_test_id,
        test_name=test.name if test else "Practice Test",
        learner_id=attempt.learner_id,
        enrollment_id=attempt.enrollment_id,
        status=AttemptStatus(attempt.status),
        total_questions=attempt.total_questions,
        duration_minutes=attempt.duration_minutes,
        pass_percentage=attempt.pass_percentage,
        started_at=attempt.started_at,
        expires_at=attempt.expires_at,
        questions=questions,
    )


def save_answers(db: Session, attempt_id: UUID, payload: AttemptAnswersUpdate) -> AttemptActiveResponse:
    attempt = _load_attempt(db, attempt_id, lock=True)
    if attempt.status != AttemptStatus.IN_PROGRESS.value:
        raise ConflictError("Cannot update answers after the attempt has been submitted.")
    if utc_now() > attempt.expires_at:
        raise ConflictError("Time limit for this attempt has expired. Submit the attempt to finalize scoring.")

    aq_map = {aq.id: aq for aq in attempt.attempt_questions}
    ans_map = {a.attempt_question_id: a for a in attempt.answers}

    for item in payload.answers:
        aq = aq_map.get(item.attempt_question_id)
        if aq is None:
            raise NotFoundError(f"Attempt question '{item.attempt_question_id}' not found.")
        valid_opt_ids = {o["id"] for o in aq.options_snapshot}
        if item.selected_option_id is not None and item.selected_option_id not in valid_opt_ids:
            raise ConflictError("Selected option does not belong to this question.")

        existing = ans_map.get(aq.id)
        if existing is not None:
            existing.selected_option_id = item.selected_option_id
            existing.answered_at = utc_now()
        else:
            db.add(
                MockTestAnswer(
                    attempt_id=attempt.id,
                    attempt_question_id=aq.id,
                    selected_option_id=item.selected_option_id,
                    answered_at=utc_now(),
                )
            )
    db.commit()
    return get_attempt_active(db, attempt_id)


def submit_attempt(db: Session, attempt_id: UUID) -> AttemptResultResponse:
    """Score an attempt server-side and prevent duplicate scoring."""
    attempt = _load_attempt(db, attempt_id, lock=True)
    if attempt.status != AttemptStatus.IN_PROGRESS.value:
        raise ConflictError("This attempt has already been scored and submitted.")

    now = utc_now()
    expired = now > attempt.expires_at
    ans_map = {a.attempt_question_id: a for a in attempt.answers}

    correct = 0
    incorrect = 0
    unanswered = 0
    for aq in attempt.attempt_questions:
        ans = ans_map.get(aq.id)
        if ans is None or ans.selected_option_id is None:
            unanswered += 1
        elif ans.selected_option_id == aq.correct_option_id_snapshot:
            correct += 1
            ans.is_correct = True
        else:
            incorrect += 1
            ans.is_correct = False

    pct = (Decimal(correct) * Decimal(100) / Decimal(attempt.total_questions)).quantize(Decimal("0.01"))
    attempt.status = AttemptStatus.EXPIRED.value if expired else AttemptStatus.SUBMITTED.value
    attempt.submitted_at = now
    attempt.correct_count = correct
    attempt.incorrect_count = incorrect
    attempt.unanswered_count = unanswered
    attempt.score_percentage = pct
    attempt.passed = pct >= Decimal(attempt.pass_percentage)
    db.commit()
    return get_attempt_results(db, attempt_id)


def get_attempt_results(db: Session, attempt_id: UUID) -> AttemptResultResponse:
    attempt = _load_attempt(db, attempt_id)
    if attempt.status == AttemptStatus.IN_PROGRESS.value:
        raise ConflictError("Results are not available until the attempt is submitted.")
    test = db.get(MockTest, attempt.mock_test_id)
    ans_map = {a.attempt_question_id: a for a in attempt.answers}

    results = []
    for aq in sorted(attempt.attempt_questions, key=lambda r: r.question_order):
        ans = ans_map.get(aq.id)
        sel = ans.selected_option_id if ans else None
        results.append(
            AttemptQuestionResult(
                id=aq.id,
                question_order=aq.question_order,
                question_text=aq.question_text_snapshot,
                category=aq.category_snapshot,
                sign_svg_key=aq.sign_svg_key_snapshot,
                options=_normalize_options(aq.options_snapshot),
                selected_option_id=sel,
                correct_option_id=aq.correct_option_id_snapshot,
                is_correct=bool(sel == aq.correct_option_id_snapshot),
                explanation=aq.explanation_snapshot,
            )
        )

    return AttemptResultResponse(
        id=attempt.id,
        mock_test_id=attempt.mock_test_id,
        test_name=test.name if test else "Practice Test",
        learner_id=attempt.learner_id,
        enrollment_id=attempt.enrollment_id,
        status=AttemptStatus(attempt.status),
        total_questions=attempt.total_questions,
        duration_minutes=attempt.duration_minutes,
        pass_percentage=attempt.pass_percentage,
        started_at=attempt.started_at,
        expires_at=attempt.expires_at,
        submitted_at=attempt.submitted_at,
        correct_count=attempt.correct_count or 0,
        incorrect_count=attempt.incorrect_count or 0,
        unanswered_count=attempt.unanswered_count or 0,
        score_percentage=attempt.score_percentage or Decimal("0.00"),
        passed=bool(attempt.passed),
        questions=results,
    )


def _serialize_attempt_summaries(db: Session, attempts: list[MockTestAttempt]) -> list[AttemptSummaryResponse]:
    test_names = {t.id: t.name for t in db.scalars(select(MockTest)).all()}
    learner_ids = {a.learner_id for a in attempts}
    learner_names = (
        {
            lid: name
            for lid, name in db.execute(
                select(Learner.id, Learner.full_name).where(Learner.id.in_(learner_ids))
            ).all()
        }
        if learner_ids
        else {}
    )
    return [
        AttemptSummaryResponse(
            id=a.id,
            mock_test_id=a.mock_test_id,
            test_name=test_names.get(a.mock_test_id, "Practice Test"),
            learner_id=a.learner_id,
            learner_name=learner_names.get(a.learner_id),
            enrollment_id=a.enrollment_id,
            status=AttemptStatus(a.status),
            total_questions=a.total_questions,
            pass_percentage=a.pass_percentage,
            started_at=a.started_at,
            expires_at=a.expires_at,
            submitted_at=a.submitted_at,
            correct_count=a.correct_count,
            score_percentage=a.score_percentage,
            passed=a.passed,
        )
        for a in attempts
    ]


def list_learner_attempts(db: Session, learner_id: UUID) -> list[AttemptSummaryResponse]:
    if db.get(Learner, learner_id) is None:
        raise NotFoundError("Learner not found.")
    attempts = list(
        db.scalars(
            select(MockTestAttempt)
            .where(MockTestAttempt.learner_id == learner_id)
            .order_by(MockTestAttempt.started_at.desc())
        ).all()
    )
    return _serialize_attempt_summaries(db, attempts)


def list_all_attempts(
    db: Session,
    *,
    learner_id: UUID | None = None,
    status: AttemptStatus | None = None,
    limit: int = 100,
) -> list[AttemptSummaryResponse]:
    stmt = select(MockTestAttempt).order_by(MockTestAttempt.started_at.desc()).limit(limit)
    if learner_id is not None:
        stmt = stmt.where(MockTestAttempt.learner_id == learner_id)
    if status is not None:
        stmt = stmt.where(MockTestAttempt.status == status.value)
    attempts = list(db.scalars(stmt).all())
    return _serialize_attempt_summaries(db, attempts)


def get_attempt_learner_id(db: Session, attempt_id: UUID) -> UUID:
    attempt = db.get(MockTestAttempt, attempt_id)
    if attempt is None:
        raise NotFoundError("Mock test attempt not found.")
    return attempt.learner_id
