import type { ExamAttemptRecord } from '../domain/attempt';
import type { ExamRecord } from '../domain/exam';
import { round2, scoreFromSavedAnswers } from '../domain/scoring';

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

/**
 * Taker-facing exam shape. Keys, rubrics, source and visibility never leave
 * this module before submit — build every attempt response from this helper.
 */
export function serializeExamForAttempt(exam: ExamRecord) {
  return {
    id: exam.id,
    title: exam.title,
    subject: exam.subject,
    topic: exam.topic,
    grade: exam.grade,
    durationMinutes: exam.durationMinutes,
    questionCount: exam.questionCount,
    questions: (exam.questions ?? [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((link) => ({
        id: link.id,
        sortOrder: link.sortOrder,
        points: link.points,
        type: link.question.type,
        difficulty: link.question.difficulty,
        stem: link.question.stem,
        choices: (link.question.choices ?? []).map((choice) => ({
          key: choice.key,
          text: choice.text,
        })),
      })),
  };
}

export function serializeAttemptView(
  attempt: ExamAttemptRecord,
  exam: ExamRecord,
) {
  return {
    id: attempt.id,
    examId: attempt.examId,
    status: attempt.status,
    startedAt: attempt.startedAt.toISOString(),
    durationSeconds: attempt.durationSeconds,
    exam: serializeExamForAttempt(exam),
    questions: serializeExamForAttempt(exam).questions,
    answers: (attempt.answers ?? []).map((answer) => ({
      examQuestionId: answer.examQuestionId,
      selectedKey: answer.selectedKey,
      essayText: answer.essayText,
    })),
    answersSavedAt: attempt.updatedAt.toISOString(),
  };
}

/** Answer keys are exposed only through this post-submit serializer. */
export function serializeExamResult(
  attempt: ExamAttemptRecord,
  exam: ExamRecord,
) {
  const links = (exam.questions ?? [])
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const saved = (attempt.answers ?? []).map((answer) => ({
    examQuestionId: answer.examQuestionId,
    selectedKey: answer.selectedKey,
    essayText: answer.essayText,
  }));
  const computed = scoreFromSavedAnswers(
    links.map((link) => ({
      examQuestionId: link.id,
      sortOrder: link.sortOrder,
      type: link.question.type,
      points: link.points,
      topic: link.question.topic || 'سایر',
      correctKey: link.question.correctKey,
      choices: link.question.choices,
    })),
    saved,
  );
  const score = attempt.score ?? computed.score;
  const maxScore = attempt.maxScore;
  const answerByQuestion = new Map(
    (attempt.answers ?? []).map((answer) => [answer.examQuestionId, answer]),
  );

  return {
    attemptId: attempt.id,
    examTitle: exam.title,
    status: attempt.status,
    score,
    maxScore,
    percent: maxScore > 0 ? round2((score / maxScore) * 100) : 0,
    correctCount: attempt.correctCount,
    wrongCount: attempt.wrongCount,
    blankCount: attempt.blankCount,
    essayPending: computed.essayPendingCount > 0,
    durationSeconds: attempt.durationSeconds,
    submittedAt: iso(attempt.submittedAt),
    questions: links.map((link) => {
      const answer = answerByQuestion.get(link.id);
      return {
        examQuestionId: link.id,
        sortOrder: link.sortOrder,
        stem: link.question.stem,
        type: link.question.type,
        points: link.points,
        selectedKey: answer?.selectedKey ?? null,
        correctKey: link.question.correctKey,
        essayText: answer?.essayText ?? null,
        isCorrect: answer?.isCorrect ?? null,
        awardedPoints: answer?.awardedPoints ?? null,
        grader: answer?.grader ?? null,
        explanation:
          link.question.type === 'essay' ? link.question.essayRubric : null,
      };
    }),
    topicBreakdown: computed.topicBreakdown,
  };
}
