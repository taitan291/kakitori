import {
  cocetTestWords,
  compareTests,
  formatWordList,
  testLabel,
  type CocetTest,
} from "../tests";
import {
  chunk,
  groupRow,
  groupSection,
  statusOf,
  type GroupRow,
  type GroupSection,
  type StatItem,
  type TallyMap,
} from "../progress";
import {
  pickWeak,
  tally,
  tallyByQuestion,
  type QuestionTally,
  type Tally,
} from "../tally";
import { VOCAB_MODES, type VocabMode } from "./modes";
import type { VocabAttempt } from "./records";
import type { Word, WordId } from "./words";

/** 英単語の統計（仕様書 13.6） */
export interface WordStats extends QuestionTally {
  questionId: WordId;
  n: number;
  /** データに無い（消された）単語なら undefined */
  word: Word | undefined;
}

export type { Tally };

export interface ModeStats extends Tally {
  mode: VocabMode;
}

/** 単語ごとの集計。解答のある単語だけを、番号順で返す */
export function statsByWord(
  attempts: readonly VocabAttempt[],
  words: readonly Word[],
): WordStats[] {
  const byId = new Map(words.map((w) => [String(w.n), w]));
  return tallyByQuestion(attempts)
    .map((s) => ({
      ...s,
      n: Number(s.questionId),
      word: byId.get(s.questionId),
    }))
    .sort((a, b) => a.n - b.n || a.questionId.localeCompare(b.questionId));
}

/** モードごとの集計（解答のあるモードだけ、決まった順） */
export function statsByMode(attempts: readonly VocabAttempt[]): ModeStats[] {
  return VOCAB_MODES.map((mode) => ({
    mode,
    ...tally(attempts.filter((a) => a.mode === mode)),
  })).filter((s) => s.total > 0);
}

export interface VocabOverall extends Tally {
  /** 解いたことのある単語の数 */
  words: number;
}

export function vocabOverall(attempts: readonly VocabAttempt[]): VocabOverall {
  return {
    ...tally(attempts),
    words: new Set(attempts.map((a) => a.questionId)).size,
  };
}

/**
 * 苦手な単語。minAttempts 回以上解いた単語を、正答率の低い順、
 * 同率なら間違えた回数の多い順に並べる。正答率100%の単語は含めない。
 */
export function weakWords(
  stats: readonly WordStats[],
  minAttempts: number,
): WordStats[] {
  return pickWeak(stats, minAttempts, (a, b) => a.n - b.n);
}

/** 文字で探す（英単語・訳。空白区切りはすべてを含むもの） */
export function matchesWord(w: Word | undefined, query: string): boolean {
  const terms = query
    .normalize("NFKC")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (terms.length === 0) return true;
  if (!w) return false;
  const text = `${w.n} ${w.en} ${w.ja}`.normalize("NFKC").toLowerCase();
  return terms.every((t) => text.includes(t));
}

/** 選んだ単語の中の集計（ホーム画面の「これまでに◯語に挑戦・正答率◯%」） */
export function wordsSummary(
  attempts: readonly VocabAttempt[],
  words: readonly Pick<Word, "n">[],
): VocabOverall {
  const ids = new Set(words.map((w) => String(w.n)));
  return vocabOverall(attempts.filter((a) => ids.has(a.questionId)));
}

/** 統計の1行（英単語）。範囲のすべての単語について作る */
export interface VocabItem extends StatItem {
  n: number;
  word: Word;
}

/** 範囲の単語（words の順）を統計の行にする。まだ解いていない単語も入る */
export function vocabItems(
  words: readonly Word[],
  byWord: readonly WordStats[],
  review: ReadonlyMap<WordId, unknown>,
): VocabItem[] {
  const stats = new Map(byWord.map((s) => [s.questionId, s]));
  const tried = new Set(stats.keys());
  return words.map((w) => {
    const id = String(w.n);
    const s = stats.get(id);
    return {
      id,
      n: w.n,
      word: w,
      status: statusOf(id, tried, review),
      total: s?.total ?? 0,
      correct: s?.correct ?? 0,
      wrong: s?.wrong ?? 0,
      rate: s?.rate ?? 0,
      history: s?.history ?? [],
    };
  });
}

/** 苦手な単語（範囲の中。最後が×のものを先に） */
export function weakVocab(
  items: readonly VocabItem[],
  minAttempts: number,
): VocabItem[] {
  return pickWeak(items, minAttempts, (a, b) => a.n - b.n);
}

/**
 * 統計の区切り（2026-12-21〜）。大カテゴリは定期テスト、小カテゴリは小テスト（日付と番号の範囲を添える）。
 * 古いテストが先。words の中でテストにない単語は「テストにない単語」に100語ずつ。
 * テストが1つもなければ、words を25語（200語より多ければ100語）ずつに区切る
 */
export function vocabSections(
  words: readonly Word[],
  tests: readonly CocetTest[],
  tried: ReadonlySet<string>,
  review: ReadonlyMap<WordId, unknown>,
  tallies: TallyMap,
): GroupSection[] {
  const inRange = new Set(words.map((w) => w.n));
  const row = (
    key: string,
    label: string,
    ns: readonly number[],
    sub?: string,
  ) =>
    groupRow(
      key,
      label,
      ns.filter((n) => inRange.has(n)).map(String),
      tried,
      review,
      tallies,
      sub,
    );
  const section = (key: string, title: string | null, rows: GroupRow[]) =>
    groupSection(key, title, rows, tried, review, tallies);
  const chunkRows = (ns: number[], size: number) =>
    chunk(ns, size).map((part) => {
      const label = `${part[0]}〜${part[part.length - 1]}`;
      return row(label, label, part);
    });
  if (tests.length === 0) {
    const ns = words.map((w) => w.n);
    return [section("range", null, chunkRows(ns, ns.length > 200 ? 100 : 25))];
  }
  const inTests = new Set<number>();
  const out: GroupSection[] = [];
  for (const t of [...tests].sort((a, b) => compareTests(b, a))) {
    const rows = t.quizzes
      .map((q) => {
        for (const n of q.words) inTests.add(n);
        return row(
          `${t.id}/${q.name}`,
          `第${q.name}回`,
          q.words,
          [shortDate(q.date), formatWordList(q.words)]
            .filter(Boolean)
            .join("・"),
        );
      })
      .filter((r) => r.ids.length > 0);
    if (rows.length) out.push(section(t.id, testLabel(t), rows));
  }
  const rest = words.map((w) => w.n).filter((n) => !inTests.has(n));
  if (rest.length)
    out.push(section("other", "テストにない単語", chunkRows(rest, 100)));
  return out;
}

/**
 * 統計の大カテゴリの単語（番号順）。test が null なら「すべて」: どれかのテストにある単語と、
 * テストにないが解いたことのある単語
 */
export function wordsInScope(
  words: readonly Word[],
  tests: readonly CocetTest[],
  test: CocetTest | null,
  tried: ReadonlySet<string>,
): Word[] {
  const ns = new Set(
    (test ? [test] : tests).flatMap((t) => cocetTestWords(t, null)),
  );
  return words.filter((w) => ns.has(w.n) || (!test && tried.has(String(w.n))));
}

/** "2026-12-08" → "12/8"（日付がなければ空） */
function shortDate(date: string | undefined): string {
  if (!date) return "";
  const [, m, d] = date.split("-");
  return `${Number(m)}/${Number(d)}`;
}
