import type { VocabMode } from "./modes";
import { isVocabMode } from "./modes";
import type { WordId } from "./words";

/** 出題範囲（番号の始まりと終わり、両端を含む） */
export interface VocabRange {
  from: number;
  to: number;
}

/** 英単語の1問の解答記録（仕様書 13.5）。形は漢字の Attempt と同じで、mode だけ違う */
export interface VocabAttempt {
  id: string;
  /** 単語の番号の文字列 */
  questionId: WordId;
  sessionId: string;
  mode: VocabMode;
  correct: boolean;
  /** 答えた日時（ISO 8601） */
  answeredAt: string;
}

/** 英単語の1回の出題の記録 */
export interface VocabSession {
  id: string;
  startedAt: string;
  finishedAt?: string;
  mode: VocabMode;
  count: number;
  range: VocabRange;
  /** 復習リストから出題した回か */
  review: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0;

export function isVocabAttempt(v: unknown): v is VocabAttempt {
  return (
    isObj(v) &&
    isStr(v.id) &&
    isStr(v.questionId) &&
    isStr(v.sessionId) &&
    isVocabMode(v.mode) &&
    typeof v.correct === "boolean" &&
    isStr(v.answeredAt) &&
    !Number.isNaN(Date.parse(v.answeredAt))
  );
}

export function isVocabRange(v: unknown): v is VocabRange {
  return (
    isObj(v) &&
    Number.isInteger(v.from) &&
    Number.isInteger(v.to) &&
    (v.from as number) >= 1 &&
    (v.from as number) <= (v.to as number)
  );
}

export function isVocabSession(v: unknown): v is VocabSession {
  return (
    isObj(v) &&
    isStr(v.id) &&
    isStr(v.startedAt) &&
    isVocabMode(v.mode) &&
    typeof v.count === "number" &&
    isVocabRange(v.range) &&
    typeof v.review === "boolean"
  );
}

export type RangeInputResult =
  { ok: true; range: VocabRange } | { ok: false; error: string };

/** 範囲の入力（全角数字も可）を検査する。max は最後の番号 */
export function parseRangeInput(
  fromText: string,
  toText: string,
  max: number,
): RangeInputResult {
  const num = (s: string) => {
    const t = s.normalize("NFKC").trim();
    return /^\d+$/.test(t) ? parseInt(t, 10) : null;
  };
  if (!fromText.trim() || !toText.trim())
    return { ok: false, error: "開始番号と終了番号を入力してください" };
  const from = num(fromText);
  const to = num(toText);
  if (from === null || to === null)
    return { ok: false, error: "番号は数字（整数）で入力してください" };
  if (from < 1 || to < 1 || from > max || to > max)
    return { ok: false, error: `番号は1〜${max}の範囲で入力してください` };
  if (from > to)
    return { ok: false, error: "開始番号は終了番号以下にしてください" };
  return { ok: true, range: { from, to } };
}

/** 保存していた範囲を、今のデータに合わせて直す。合わなければ初期値（1〜25） */
export function sanitizeVocabRange(v: unknown, max: number): VocabRange {
  const fallback = { from: 1, to: Math.min(25, Math.max(1, max)) };
  if (!isVocabRange(v) || max < 1) return fallback;
  if (v.from > max) return fallback;
  return { from: v.from, to: Math.min(v.to, max) };
}

export const inRange = (n: number, r: VocabRange) => n >= r.from && n <= r.to;
