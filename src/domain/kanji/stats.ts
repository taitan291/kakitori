import { toKatakana } from "./kanji-list";
import {
  groupRow,
  groupSection,
  statItem,
  type GroupSection,
  type StatItem,
  type TallyMap,
} from "../progress";
import { groupRoundsByTest, testLabel, type KanjiTest } from "../tests";
import { pickWeak, tallyByQuestion, type QuestionTally } from "../tally";
import type { Attempt, Question, QuestionId } from "../types";

export interface QuestionStats extends QuestionTally {
  questionId: QuestionId;
  /** 問題データに無い（削除された）問題なら undefined。仕様書 7.6 */
  question: Question | undefined;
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
  return list.map((question) => ({
    ...statItem(question.id, stats.get(question.id), review),
    question,
  }));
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

/**
 * 統計の区切り（2026-12-21〜）。大カテゴリはテスト（漢字の小テストの範囲。kanji/<テストID>）、
 * 小カテゴリは第n回。出題範囲・一覧と同じく古いテストが先で、どのテストにもない回は「そのほか」
 */
export function kanjiSections(
  list: readonly Question[],
  tests: readonly KanjiTest[],
  tried: ReadonlySet<string>,
  review: ReadonlyMap<QuestionId, unknown>,
  tallies: TallyMap,
): GroupSection[] {
  const byRound = new Map<number, string[]>();
  for (const q of list) {
    const ids = byRound.get(q.round) ?? [];
    ids.push(q.id);
    byRound.set(q.round, ids);
  }
  return groupRoundsByTest([...byRound.keys()], tests).map((g) =>
    groupSection(
      g.test?.id ?? "other",
      g.test ? testLabel(g.test) : tests.length ? "そのほか" : null,
      g.rounds.map((r) =>
        groupRow(
          String(r),
          `第${r}回`,
          byRound.get(r)!,
          tried,
          review,
          tallies,
        ),
      ),
      tried,
      review,
      tallies,
    ),
  );
}

/** そのテストの問題（list の順）。test が null ならすべて */
export function questionsInTest(
  list: readonly Question[],
  test: KanjiTest | null,
): Question[] {
  if (!test) return [...list];
  const rounds = new Set(test.rounds);
  return list.filter((q) => rounds.has(q.round));
}

/** 1つずつの一覧で探す（漢字・読み・例文・意味。ひらがなでも読みが見つかる） */
export function matchesKanji(item: KanjiItem, query: string): boolean {
  if (!query) return true;
  const q = item.question;
  return toKatakana(`${q.kanji} ${q.yomi} ${q.furu} ${q.imi}`).includes(
    toKatakana(query),
  );
}
