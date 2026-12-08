import { sortAttempts, type AnswerRecord } from "./review";

/** 漢字と英単語で共通の集計（仕様書 5.3・13.6） */
export interface Tally {
  total: number;
  correct: number;
  /** 正答率（0〜1）。解答なしは 0 */
  rate: number;
}

/** 表の並べ替えの向き */
export type SortDir = "asc" | "desc";

/** 正答率。解答なしは 0 */
export const rate = (correct: number, total: number): number =>
  total === 0 ? 0 : correct / total;

/** 解答の数・正解の数・正答率 */
export function tally(attempts: readonly { correct: boolean }[]): Tally {
  const correct = attempts.filter((a) => a.correct).length;
  return {
    total: attempts.length,
    correct,
    rate: rate(correct, attempts.length),
  };
}

export interface QuestionTally extends Tally {
  questionId: string;
  wrong: number;
  /** ○×の履歴（古い順） */
  history: boolean[];
}

/** 問題（単語）ごとの集計。解答のある問題だけを、最初に解いた順で返す */
export function tallyByQuestion(
  attempts: readonly AnswerRecord[],
): QuestionTally[] {
  const map = new Map<string, QuestionTally>();
  for (const a of sortAttempts(attempts)) {
    let s = map.get(a.questionId);
    if (!s) {
      s = {
        questionId: a.questionId,
        total: 0,
        correct: 0,
        wrong: 0,
        rate: 0,
        history: [],
      };
      map.set(a.questionId, s);
    }
    s.total++;
    if (a.correct) s.correct++;
    else s.wrong++;
    s.history.push(a.correct);
  }
  return [...map.values()].map((s) => ({
    ...s,
    rate: rate(s.correct, s.total),
  }));
}

/**
 * 苦手なもの（仕様書 5.3）。minAttempts 回以上解いて間違えたことがあるものを、
 * 最後の解答が×のものを先に、その中で正答率の低い順、同率なら間違えた回数の多い順に並べる。
 * それも同じなら tie の順。
 */
export function pickWeak<
  T extends Pick<QuestionTally, "total" | "rate" | "wrong" | "history">,
>(stats: readonly T[], minAttempts: number, tie: (a: T, b: T) => number): T[] {
  return stats
    .filter((s) => s.total >= minAttempts && s.wrong > 0)
    .sort(
      (a, b) =>
        Number(lastWrong(b)) - Number(lastWrong(a)) ||
        a.rate - b.rate ||
        b.wrong - a.wrong ||
        tie(a, b),
    );
}

/** 最後の解答が×か */
export function lastWrong(s: Pick<QuestionTally, "history">): boolean {
  return s.history.length > 0 && !s.history[s.history.length - 1];
}
