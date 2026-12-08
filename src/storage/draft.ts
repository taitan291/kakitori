import type { QuizState } from "../domain/quiz-session";
import { sanitizeOps, type Op } from "../handwriting/strokes";

/** 採点前の手書きの回（仕様書 4.3、4.4、13.4）。漢字・英単語で共通の部分。同時に1つまで */
export interface Draft {
  quiz: QuizState;
  /** 各問題の手書き操作の列 */
  inks: Op[][];
  savedAt: string;
}

/** 保存された下書きを検査する。壊れていれば null（再開を聞かずに捨てる） */
export function sanitizeDraft(value: unknown): Draft | null {
  if (typeof value !== "object" || value === null) return null;
  const d = value as Partial<Draft>;
  const q = d.quiz;
  if (!q || !Array.isArray(q.questionIds) || q.questionIds.length === 0)
    return null;
  if (!q.questionIds.every((id) => typeof id === "string")) return null;
  if (q.phase !== "answering" && q.phase !== "grading") return null;
  if (q.mode !== "normal" && q.mode !== "review") return null;
  if (typeof q.sessionId !== "string" || typeof q.startedAt !== "string")
    return null;
  const n = q.questionIds.length;
  const grades = Array.from({ length: n }, (_, i) => {
    const g = Array.isArray(q.grades) ? q.grades[i] : null;
    return typeof g === "boolean" ? g : null;
  });
  const index = Number.isInteger(q.index)
    ? Math.min(Math.max(q.index, 0), n - 1)
    : 0;
  // 1問ずつ採点する回の「答え合わせをしたか」。○× の付いた問題は答え合わせ済みとみなす
  const revealed = Array.isArray(q.revealed)
    ? Array.from(
        { length: n },
        (_, i) => q.revealed?.[i] === true || grades[i] !== null,
      )
    : undefined;
  // 「分からない」を押した問題は×で決まり
  const gaveUp = Array.isArray(q.gaveUp)
    ? Array.from({ length: n }, (_, i) => q.gaveUp?.[i] === true)
    : undefined;
  gaveUp?.forEach((g, i) => {
    if (g) grades[i] = false;
  });
  const quiz: QuizState = { ...q, grades, index };
  if (revealed) {
    gaveUp?.forEach((g, i) => {
      if (g) revealed[i] = true;
    });
    quiz.revealed = revealed;
  } else delete quiz.revealed;
  if (gaveUp?.some((g) => g)) quiz.gaveUp = gaveUp;
  else delete quiz.gaveUp;
  return {
    quiz,
    inks: q.questionIds.map((_, i) =>
      sanitizeOps(Array.isArray(d.inks) ? d.inks[i] : undefined),
    ),
    savedAt: typeof d.savedAt === "string" ? d.savedAt : "",
  };
}
