import type { Attempt, Mode, QuestionId, RangeSpec, Session } from "./types";

/**
 * 1回の出題の状態（設計計画書 4.2）。
 * answering ──finish──▶ grading ──confirm──▶ confirmed
 * 1問ずつ採点する回（revealed がある回）は、answering の中で 1問ごとに 答え合わせ → ○× をして、
 * 全問に ○× が付いたら finish → confirm へ進む。
 * 手書きのデータ本体は持たない（handwriting と storage の担当）。
 */
export type QuizPhase = "answering" | "grading" | "confirmed";

export interface QuizState {
  sessionId: string;
  mode: Mode;
  startedAt: string;
  range?: RangeSpec;
  questionIds: QuestionId[];
  /** 解答中・採点中に表示している問題の位置 */
  index: number;
  phase: QuizPhase;
  /** 各問題の ○(true) / ×(false) / 未採点(null) */
  grades: (boolean | null)[];
  /** 1問ずつ採点する回だけ: 各問題の答え合わせをしたか（正しい答えを見たか） */
  revealed?: boolean[];
  /** 「分からない」を押した問題（×で決まり、正しい答えを見られる）。押したことがない回にはない */
  gaveUp?: boolean[];
}

export interface StartOptions {
  sessionId: string;
  mode: Mode;
  startedAt: string;
  questionIds: readonly QuestionId[];
  range?: RangeSpec;
  /** 1問ずつ採点する（答えるたびにその場で答え合わせ） */
  each?: boolean;
}

export function startQuiz(o: StartOptions): QuizState {
  if (o.questionIds.length === 0) throw new Error("問題が1問もありません");
  return {
    sessionId: o.sessionId,
    mode: o.mode,
    startedAt: o.startedAt,
    ...(o.range ? { range: o.range } : {}),
    questionIds: [...o.questionIds],
    index: 0,
    phase: "answering",
    grades: o.questionIds.map(() => null),
    ...(o.each ? { revealed: o.questionIds.map(() => false) } : {}),
  };
}

/** 1問ずつ採点する回か */
export function isEach(state: QuizState): boolean {
  return Array.isArray(state.revealed);
}

/** i 問目の答え合わせをしたか（1問ずつ採点する回だけ true になる） */
export function isRevealed(state: QuizState, index: number): boolean {
  return state.revealed?.[index] === true;
}

/** i 問目に「分からない」を押したか */
export function isGaveUp(state: QuizState, index: number): boolean {
  return state.gaveUp?.[index] === true;
}

/**
 * 「分からない」（2026-12-08 ユーザー要望）。解答中に押すと、その問題を×で決め、正しい答えを見せる。
 * 1問ずつ採点する回は答え合わせもしたことにする。決めた×は付け直せない
 */
export function giveUp(state: QuizState, index: number): QuizState {
  if (
    state.phase !== "answering" ||
    index < 0 ||
    index >= state.questionIds.length ||
    (isEach(state) && index > frontier(state)) ||
    isGaveUp(state, index)
  )
    return state;
  const gaveUp = state.gaveUp
    ? [...state.gaveUp]
    : state.questionIds.map(() => false);
  gaveUp[index] = true;
  const grades = [...state.grades];
  grades[index] = false;
  const next: QuizState = { ...state, gaveUp, grades };
  if (state.revealed) {
    const revealed = [...state.revealed];
    revealed[index] = true;
    next.revealed = revealed;
  }
  return next;
}

/**
 * 1問ずつ採点する回で、解答中に行ける一番先の位置。
 * まだ ○× のない最初の問題（全部付いていれば最後の問題）より先には進めない
 */
export function frontier(state: QuizState): number {
  const i = state.grades.findIndex((g) => g === null);
  return i === -1 ? state.questionIds.length - 1 : i;
}

export function goTo(state: QuizState, index: number): QuizState {
  if (state.phase === "confirmed") return state;
  const last =
    state.phase === "answering" && isEach(state)
      ? frontier(state)
      : state.questionIds.length - 1;
  const i = Math.max(0, Math.min(last, index));
  return { ...state, index: i };
}

/** 1問ずつ採点する回で、i 問目の答え合わせをする（正しい答えを見せ、○× を付けられるようにする） */
export function reveal(state: QuizState, index: number): QuizState {
  if (
    state.phase !== "answering" ||
    !state.revealed ||
    index < 0 ||
    index >= state.revealed.length ||
    index > frontier(state)
  )
    return state;
  const revealed = [...state.revealed];
  revealed[index] = true;
  return { ...state, revealed };
}

/** 未記入の問題の位置（確認は画面が出す）。hasInk[i] は i 問目に何か書いてあるか */
export function blankIndices(hasInk: readonly boolean[]): number[] {
  return hasInk.flatMap((ink, i) => (ink ? [] : [i]));
}

/** 解答を終えて採点に進む。○× のない最初の問題から（「分からない」の問題は飛ばす。全部付いていれば1問目） */
export function finish(state: QuizState): QuizState {
  if (state.phase !== "answering") return state;
  const first = state.grades.findIndex((g) => g === null);
  return { ...state, phase: "grading", index: Math.max(0, first) };
}

/** ○× を付ける（付け直しもできる）。1問ずつ採点する回は、答え合わせをした問題に解答中でも付けられる */
export function grade(
  state: QuizState,
  index: number,
  correct: boolean,
): QuizState {
  if (index < 0 || index >= state.grades.length) return state;
  // 「分からない」を押した問題は×のまま
  if (isGaveUp(state, index)) return state;
  const ok =
    state.phase === "grading" ||
    (state.phase === "answering" && isRevealed(state, index));
  if (!ok) return state;
  const grades = [...state.grades];
  grades[index] = correct;
  return { ...state, grades };
}

/** 全問に ○× が付いたか */
export function allGraded(state: QuizState): boolean {
  return state.grades.every((g) => g !== null);
}

export function canConfirm(state: QuizState): boolean {
  return state.phase === "grading" && allGraded(state);
}

export interface ConfirmResult {
  state: QuizState;
  session: Session;
  attempts: Attempt[];
}

/** 採点を確定する。全問に ○× が付いていなければ null */
export function confirm(
  state: QuizState,
  answeredAt: string,
  makeId: () => string,
): ConfirmResult | null {
  if (!canConfirm(state)) return null;
  const attempts = state.questionIds.map<Attempt>((questionId, i) => ({
    id: makeId(),
    questionId,
    sessionId: state.sessionId,
    mode: state.mode,
    correct: state.grades[i] === true,
    answeredAt,
  }));
  const session: Session = {
    id: state.sessionId,
    startedAt: state.startedAt,
    finishedAt: answeredAt,
    mode: state.mode,
    count: state.questionIds.length,
    ...(state.range ? { range: state.range } : {}),
  };
  return { state: { ...state, phase: "confirmed" }, session, attempts };
}

/** × だった問題（「間違えた問題だけもう一度」用。仕様書 6.2） */
export function wrongQuestionIds(state: QuizState): QuestionId[] {
  return state.questionIds.filter((_, i) => state.grades[i] === false);
}
