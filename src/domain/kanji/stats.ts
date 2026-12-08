import { parseQuestionId } from "./questions";
import { toKatakana } from "./kanji-list";
import {
  progressOf,
  statusOf,
  type GroupSection,
  type StatItem,
} from "../progress";
import { groupRoundsByTest, testLabel, type KanjiTest } from "../tests";
import { sortAttempts } from "../review";
import {
  pickWeak,
  rate,
  tally,
  tallyByQuestion,
  type QuestionTally,
  type Tally,
} from "../tally";
import type { Attempt, Question, QuestionId } from "../types";

export interface QuestionStats extends QuestionTally {
  questionId: QuestionId;
  /** 問題データに無い（削除された）問題なら undefined。仕様書 7.6 */
  question: Question | undefined;
}

export interface RoundStats extends Tally {
  round: number;
}

export interface OverallStats extends Tally {
  /** 直近の回（sessionId）の結果 */
  lastSession: {
    sessionId: string;
    total: number;
    correct: number;
    answeredAt: string;
  } | null;
}

/** 漢字（問題）ごとの集計。解答のある問題だけを、問題の並び順（削除された問題は最後）で返す */
export function statsByQuestion(
  attempts: readonly Attempt[],
  questions: readonly Question[],
): QuestionStats[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const order = new Map(questions.map((q, i) => [q.id, i]));
  return tallyByQuestion(attempts)
    .map((s) => ({ ...s, question: byId.get(s.questionId) }))
    .sort(
      (a, b) =>
        (order.get(a.questionId) ?? Infinity) -
          (order.get(b.questionId) ?? Infinity) ||
        a.questionId.localeCompare(b.questionId),
    );
}

/** 回（第49回など）ごとの集計。問題IDから回を取る */
export function statsByRound(attempts: readonly Attempt[]): RoundStats[] {
  const map = new Map<number, RoundStats>();
  for (const a of attempts) {
    const ref = parseQuestionId(a.questionId);
    if (!ref) continue;
    const s = map.get(ref.round) ?? {
      round: ref.round,
      total: 0,
      correct: 0,
      rate: 0,
    };
    s.total++;
    if (a.correct) s.correct++;
    map.set(ref.round, s);
  }
  return [...map.values()]
    .map((s) => ({ ...s, rate: rate(s.correct, s.total) }))
    .sort((a, b) => a.round - b.round);
}

export function overallStats(attempts: readonly Attempt[]): OverallStats {
  const sorted = sortAttempts(attempts);
  const last = sorted[sorted.length - 1];
  let lastSession: OverallStats["lastSession"] = null;
  if (last) {
    const inSession = attempts.filter((a) => a.sessionId === last.sessionId);
    lastSession = {
      sessionId: last.sessionId,
      total: inSession.length,
      correct: inSession.filter((a) => a.correct).length,
      answeredAt: last.answeredAt,
    };
  }
  return { ...tally(attempts), lastSession };
}

/**
 * 苦手な漢字（仕様書 5.3）。minAttempts 回以上解いた問題を、正答率の低い順、
 * 同率なら間違えた回数の多い順に並べる。正答率100%の問題は含めない。
 */
export function weakQuestions(
  stats: readonly QuestionStats[],
  minAttempts: number,
): QuestionStats[] {
  return pickWeak(stats, minAttempts, (a, b) =>
    a.questionId.localeCompare(b.questionId),
  );
}

/** 統計の1行（漢字）。範囲のすべての問題について作る */
export interface KanjiItem extends StatItem {
  question: Question;
}

/** 範囲の問題（list の順）を統計の行にする。まだ解いていない問題も入る */
export function kanjiItems(
  list: readonly Question[],
  byQuestion: readonly QuestionStats[],
  review: ReadonlyMap<QuestionId, unknown>,
): KanjiItem[] {
  const stats = new Map(byQuestion.map((s) => [s.questionId, s]));
  const tried = new Set(stats.keys());
  return list.map((q) => {
    const s = stats.get(q.id);
    return {
      id: q.id,
      question: q,
      status: statusOf(q.id, tried, review),
      total: s?.total ?? 0,
      correct: s?.correct ?? 0,
      wrong: s?.wrong ?? 0,
      rate: s?.rate ?? 0,
      history: s?.history ?? [],
    };
  });
}

/** 苦手な漢字（範囲の中。最後が×のものを先に） */
export function weakKanji(
  items: readonly KanjiItem[],
  minAttempts: number,
): KanjiItem[] {
  const order = new Map(items.map((s, i) => [s.id, i]));
  return pickWeak(
    items,
    minAttempts,
    (a, b) => order.get(a.id)! - order.get(b.id)!,
  );
}

/** 回ごとの「覚えた」の行を、定期テストごとに区切る（出題範囲・一覧と同じく古いテストが先） */
export function kanjiSections(
  list: readonly Question[],
  tests: readonly KanjiTest[],
  tried: ReadonlySet<string>,
  review: ReadonlyMap<QuestionId, unknown>,
): GroupSection[] {
  const byRound = new Map<number, string[]>();
  for (const q of list) {
    const ids = byRound.get(q.round) ?? [];
    ids.push(q.id);
    byRound.set(q.round, ids);
  }
  return groupRoundsByTest([...byRound.keys()], tests).map((g) => ({
    key: g.test?.id ?? "other",
    title: g.test ? testLabel(g.test) : tests.length ? "そのほか" : null,
    rows: g.rounds.map((r) => {
      const ids = byRound.get(r)!;
      return {
        key: String(r),
        label: `第${r}回`,
        ids,
        progress: progressOf(ids, tried, review),
      };
    }),
  }));
}

/** 1つずつの一覧で探す（漢字・読み・例文・意味。ひらがなでも読みが見つかる） */
export function matchesKanji(item: KanjiItem, query: string): boolean {
  if (!query) return true;
  const q = item.question;
  return toKatakana(`${q.kanji} ${q.yomi} ${q.furu} ${q.imi}`).includes(
    toKatakana(query),
  );
}
