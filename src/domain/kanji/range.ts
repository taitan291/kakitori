import { compareRefs, listRounds } from "./questions";
import type { Question, QuestionId, RangeSpec } from "../types";

export const EMPTY_RANGE: RangeSpec = { spans: [], rounds: [] };

/**
 * 範囲に入る問題のIDを、問題の並び順で重複なく返す（仕様書 9.4）。
 * spans は両端を含み、間の回はすべて含む。from と to が逆でも受け付ける。
 */
export function resolveRange(
  questions: readonly Question[],
  range: RangeSpec,
): QuestionId[] {
  const rounds = new Set(range.rounds);
  const spans = range.spans.map(({ from, to }) =>
    compareRefs(from, to) <= 0 ? { from, to } : { from: to, to: from },
  );
  return questions
    .filter(
      (q) =>
        rounds.has(q.round) ||
        spans.some(
          (s) => compareRefs(s.from, q) <= 0 && compareRefs(q, s.to) <= 0,
        ),
    )
    .map((q) => q.id);
}

export function isEmptyRange(range: RangeSpec): boolean {
  return range.spans.length === 0 && range.rounds.length === 0;
}

/** 範囲の短い説明（例: "第49回5番〜第50回3番、第53回"） */
export function describeRange(range: RangeSpec): string {
  const parts = [
    ...range.spans.map(
      ({ from, to }) =>
        `第${from.round}回${from.number}番〜第${to.round}回${to.number}番`,
    ),
    ...[...range.rounds].sort((a, b) => a - b).map((r) => `第${r}回`),
  ];
  return parts.length ? parts.join("、") : "（なし）";
}

/**
 * 範囲の短い説明。続いた回はまとめる（例: 「第49〜60回」「第49〜52回、第58回」）。
 * 出題の設定などで、回を1つずつ並べると長くなるため（2026-12-08 ユーザー要望「使いにくい」）
 */
export function compactRange(range: RangeSpec): string {
  const rounds = [...new Set(range.rounds)].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < rounds.length;) {
    let j = i;
    while (j + 1 < rounds.length && rounds[j + 1] === rounds[j]! + 1) j++;
    runs.push(i === j ? `第${rounds[i]}回` : `第${rounds[i]}〜${rounds[j]}回`);
    i = j + 1;
  }
  const parts = [
    ...range.spans.map(
      ({ from, to }) =>
        `第${from.round}回${from.number}番〜第${to.round}回${to.number}番`,
    ),
    ...runs,
  ];
  return parts.length ? parts.join("、") : "（なし）";
}

/** 保存された値を検査して RangeSpec にする。壊れていれば null。 */
export function sanitizeRange(value: unknown): RangeSpec | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const isRef = (r: unknown): r is { round: number; number: number } =>
    typeof r === "object" &&
    r !== null &&
    Number.isInteger((r as Record<string, unknown>).round) &&
    Number.isInteger((r as Record<string, unknown>).number);
  if (!Array.isArray(v.spans) || !Array.isArray(v.rounds)) return null;
  const spans = (v.spans as unknown[]).filter(
    (s): s is RangeSpec["spans"][number] =>
      typeof s === "object" &&
      s !== null &&
      isRef((s as Record<string, unknown>).from) &&
      isRef((s as Record<string, unknown>).to),
  );
  const rounds = (v.rounds as unknown[]).filter((r): r is number =>
    Number.isInteger(r),
  );
  return {
    spans: spans.map((s) => ({
      from: { round: s.from.round, number: s.from.number },
      to: { round: s.to.round, number: s.to.number },
    })),
    rounds,
  };
}

/** 問題に出てくるすべての回を選んだ範囲 */
export function allRoundsRange(questions: readonly Question[]): RangeSpec {
  return { spans: [], rounds: listRounds(questions) };
}

/**
 * 出題設定を開いたときの範囲（仕様書 9.4）。前回の範囲を、今の問題データに合わせて戻す。
 * - 前回の範囲がなければ、すべての回
 * - 今の問題データにない回と、1問も入らない「始まり〜終わり」は外す
 * - 前回すべての回を選んでいたなら、そのあと増えた回も選ぶ（一部だけなら増えた回は選ばない）。
 *   knownRounds は前回保存したときにあった回。分からなければ増えた回は選ばない
 * - 戻した範囲に1問も入らなければ、すべての回
 */
export function restoreRange(
  questions: readonly Question[],
  saved: RangeSpec | null,
  knownRounds: readonly number[] | null,
): RangeSpec {
  const all = allRoundsRange(questions);
  if (!saved) return all;
  const present = new Set(all.rounds);
  const rounds = new Set(saved.rounds.filter((r) => present.has(r)));
  if (
    knownRounds &&
    knownRounds.length > 0 &&
    knownRounds.every((r) => saved.rounds.includes(r))
  ) {
    const known = new Set(knownRounds);
    for (const r of all.rounds) if (!known.has(r)) rounds.add(r);
  }
  const restored: RangeSpec = {
    spans: saved.spans.filter(
      (s) => resolveRange(questions, { spans: [s], rounds: [] }).length > 0,
    ),
    rounds: [...rounds].sort((a, b) => a - b),
  };
  return resolveRange(questions, restored).length > 0 ? restored : all;
}
