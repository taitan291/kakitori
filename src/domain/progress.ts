import { computeReview, sortAttempts, type AnswerRecord } from "./review";
import { rate, type QuestionTally, type Tally } from "./tally";

/**
 * 統計の「覚えた／復習中／まだ」（漢字と英単語で共通、2026-12-08〜）。
 * - known（覚えた）: 解いたことがあり、復習リストにない
 * - review（復習中）: 復習リストにある（×で入り、別々の回で3回続けて○で外れる）
 * - fresh（まだ）: 一度も解いていない
 */
export type ItemStatus = "known" | "review" | "fresh";

export const STATUS_LABEL: Record<ItemStatus, string> = {
  known: "覚えた",
  review: "復習中",
  fresh: "まだ",
};

export interface Progress {
  total: number;
  known: number;
  review: number;
  fresh: number;
}

export interface ProgressIds extends Progress {
  /** 状態ごとのID（ids の順のまま） */
  ids: Record<ItemStatus, string[]>;
}

function statusOf(
  id: string,
  tried: ReadonlySet<string>,
  review: ReadonlyMap<string, unknown>,
): ItemStatus {
  if (review.has(id)) return "review";
  return tried.has(id) ? "known" : "fresh";
}

/** 解いたことのある問題のID */
export function triedIds(attempts: readonly AnswerRecord[]): Set<string> {
  return new Set(attempts.map((a) => a.questionId));
}

/** ids（範囲の問題）の「覚えた／復習中／まだ」の数とID */
export function progressOf(
  ids: readonly string[],
  tried: ReadonlySet<string>,
  review: ReadonlyMap<string, unknown>,
): ProgressIds {
  const out: Record<ItemStatus, string[]> = {
    known: [],
    review: [],
    fresh: [],
  };
  for (const id of new Set(ids)) out[statusOf(id, tried, review)].push(id);
  return {
    total: out.known.length + out.review.length + out.fresh.length,
    known: out.known.length,
    review: out.review.length,
    fresh: out.fresh.length,
    ids: out,
  };
}

/** 夜の区切り。夜中の0時〜4時に解いたものは前の日（前の夜）に数える */
const NIGHT_CUTOFF_HOUR = 4;

/** 解いた時刻（ISO 8601）を、その夜の日付 "YYYY-MM-DD"（端末の時刻で）にする */
export function nightOf(answeredAt: string): string {
  const d = new Date(Date.parse(answeredAt) - NIGHT_CUTOFF_HOUR * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export interface Night {
  /** その夜の日付 "YYYY-MM-DD" */
  date: string;
  total: number;
  correct: number;
  /** その夜が終わったときの「覚えた」の数（範囲の中） */
  known: number;
  /** 前の夜からの「覚えた」の増減（最初の夜は known と同じ） */
  gained: number;
}

/**
 * 勉強した夜ごとの記録（日の間隔は使わず、解いた夜だけを並べる。古い順）。
 * ids を渡すと、その問題の記録だけで数える。limit で新しい夜だけにする。
 */
export function nightsOf(
  attempts: readonly AnswerRecord[],
  graduateStreak: number,
  ids: ReadonlySet<string> | null = null,
  limit = 7,
): Night[] {
  const sorted = sortAttempts(
    ids ? attempts.filter((a) => ids.has(a.questionId)) : attempts,
  );
  const byNight = new Map<string, number>(); // 夜 → その夜の最後の解答の位置（含まない）
  const counts = new Map<string, { total: number; correct: number }>();
  sorted.forEach((a, i) => {
    const night = nightOf(a.answeredAt);
    byNight.set(night, i + 1);
    const c = counts.get(night) ?? { total: 0, correct: 0 };
    c.total++;
    if (a.correct) c.correct++;
    counts.set(night, c);
  });
  const dates = [...byNight.keys()].sort();
  const knownAfter = (date: string | undefined) => {
    if (!date) return 0;
    const upto = sorted.slice(0, byNight.get(date));
    const review = computeReview(upto, graduateStreak);
    return [...triedIds(upto)].filter((id) => !review.has(id)).length;
  };
  const shown = dates.slice(-limit);
  let prev = knownAfter(dates[dates.length - shown.length - 1]);
  return shown.map((date) => {
    const known = knownAfter(date);
    const night = { date, ...counts.get(date)!, known, gained: known - prev };
    prev = known;
    return night;
  });
}

/** 夜の日付の表示（今夜なら「今日」、それ以外は「12/5」） */
export function nightLabel(date: string, now: Date = new Date()): string {
  if (date === nightOf(now.toISOString())) return "今日";
  const [, m, d] = date.split("-");
  return `${Number(m)}/${Number(d)}`;
}

/** 統計の1行（漢字1字・英単語1語。漢字と英単語で共通） */
export interface StatItem {
  id: string;
  status: ItemStatus;
  total: number;
  correct: number;
  wrong: number;
  rate: number;
  /** ○×の履歴（古い順） */
  history: boolean[];
}

/** 統計の1行を作る。s はその問題の集計（まだ解いていなければ undefined） */
export function statItem(
  id: string,
  s: QuestionTally | undefined,
  review: ReadonlyMap<string, unknown>,
): StatItem {
  return {
    id,
    status: review.has(id) ? "review" : s ? "known" : "fresh",
    total: s?.total ?? 0,
    correct: s?.correct ?? 0,
    wrong: s?.wrong ?? 0,
    rate: s?.rate ?? 0,
    history: s?.history ?? [],
  };
}

/** 小カテゴリ（漢字は第n回、英単語は小テスト）の1行 */
export interface GroupRow {
  key: string;
  label: string;
  /** 小さく添える説明（英単語の日付と番号の範囲など） */
  sub?: string;
  ids: string[];
  progress: Progress;
  /** その問題の解答数・正答率 */
  answered: Tally;
}

/** 大カテゴリ（漢字は小テストの範囲＝テスト、英単語は定期テスト）。title が null なら見出しなし */
export interface GroupSection {
  key: string;
  title: string | null;
  rows: GroupRow[];
  /** 区切り全体の「覚えた」と解答数・正答率 */
  progress: Progress;
  answered: Tally;
}

/** 問題ごとの解答数と正解数（区切りの正答率を出すのに使う） */
export type TallyMap = ReadonlyMap<string, { total: number; correct: number }>;

export function tallyMap(attempts: readonly AnswerRecord[]): TallyMap {
  const map = new Map<string, { total: number; correct: number }>();
  for (const a of attempts) {
    const t = map.get(a.questionId) ?? { total: 0, correct: 0 };
    t.total++;
    if (a.correct) t.correct++;
    map.set(a.questionId, t);
  }
  return map;
}

/** ids の問題の解答数・正答率 */
function tallyOf(ids: readonly string[], tallies: TallyMap): Tally {
  let total = 0;
  let correct = 0;
  for (const id of new Set(ids)) {
    const t = tallies.get(id);
    if (!t) continue;
    total += t.total;
    correct += t.correct;
  }
  return { total, correct, rate: rate(correct, total) };
}

/** 小カテゴリの1行を作る */
export function groupRow(
  key: string,
  label: string,
  ids: string[],
  tried: ReadonlySet<string>,
  review: ReadonlyMap<string, unknown>,
  tallies: TallyMap,
  sub?: string,
): GroupRow {
  return {
    key,
    label,
    ...(sub ? { sub } : {}),
    ids,
    progress: progressOf(ids, tried, review),
    answered: tallyOf(ids, tallies),
  };
}

/** 大カテゴリの区切りを作る（全体の数は行の問題を合わせて数える） */
export function groupSection(
  key: string,
  title: string | null,
  rows: GroupRow[],
  tried: ReadonlySet<string>,
  review: ReadonlyMap<string, unknown>,
  tallies: TallyMap,
): GroupSection {
  const ids = rows.flatMap((r) => r.ids);
  return {
    key,
    title,
    rows,
    progress: progressOf(ids, tried, review),
    answered: tallyOf(ids, tallies),
  };
}

/**
 * 統計の大カテゴリの初めの選び方: 最後に解いた問題が入っているテスト。
 * 記録がテストの問題にひとつもなければ、いちばん新しいテスト（tests の先頭）。テストがなければ null
 */
export function latestTestId<T extends { id: string }>(
  tests: readonly T[],
  attempts: readonly AnswerRecord[],
  idsOf: (test: T) => ReadonlySet<string>,
): string | null {
  if (tests.length === 0) return null;
  const sets = tests.map((t) => [t.id, idsOf(t)] as const);
  const sorted = sortAttempts(attempts);
  for (let i = sorted.length - 1; i >= 0; i--) {
    const id = sorted[i]!.questionId;
    const hit = sets.find(([, ids]) => ids.has(id));
    if (hit) return hit[0];
  }
  return tests[0]!.id;
}

export type ItemSortKey = "order" | "rate" | "wrong" | "total";

/** 1つずつの一覧の並べ替え（同じ値どうしは元の順のまま） */
export function sortItems<T extends StatItem>(
  items: readonly T[],
  key: ItemSortKey,
  reverse = false,
): T[] {
  const sign = reverse ? -1 : 1;
  const value = (s: StatItem) =>
    key === "rate"
      ? // まだ解いていないものは最後
        s.total === 0
        ? Infinity
        : s.rate
      : key === "wrong"
        ? -s.wrong
        : key === "total"
          ? -s.total
          : 0;
  return items
    .map((s, i) => ({ s, i }))
    .sort((a, b) => sign * (value(a.s) - value(b.s) || a.i - b.i))
    .map(({ s }) => s);
}

/** count 個ずつの区切り（英単語を番号で選んでいるときの行に使う） */
export function chunk<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
