import {
  cocetTestWords,
  formatWordList,
  testLabel,
  type CocetQuiz,
  type CocetTest,
  type TestPicks,
} from "../tests";
import {
  chunk,
  progressOf,
  statusOf,
  type GroupSection,
  type StatItem,
} from "../progress";
import {
  pickWeak,
  rate,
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

export interface BlockStats extends Tally {
  from: number;
  to: number;
  /** 解いたことのある単語の数 */
  tried: number;
  /** その区切りにある単語の数 */
  size: number;
}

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

/** 100語ごとなどの区切りの集計。単語の無い区切りは出さない */
export function statsByBlock(
  attempts: readonly VocabAttempt[],
  words: readonly Word[],
  blockSize = 100,
): BlockStats[] {
  const blockOf = (n: number) => Math.floor((n - 1) / blockSize);
  const blocks = new Map<number, BlockStats>();
  const ensure = (b: number) => {
    let s = blocks.get(b);
    if (!s) {
      s = {
        from: b * blockSize + 1,
        to: (b + 1) * blockSize,
        tried: 0,
        size: 0,
        total: 0,
        correct: 0,
        rate: 0,
      };
      blocks.set(b, s);
    }
    return s;
  };
  for (const w of words) ensure(blockOf(w.n)).size++;
  const tried = new Set<string>();
  for (const a of attempts) {
    const n = Number(a.questionId);
    if (!Number.isInteger(n) || n < 1) continue;
    const s = ensure(blockOf(n));
    s.total++;
    if (a.correct) s.correct++;
    if (!tried.has(a.questionId)) {
      tried.add(a.questionId);
      s.tried++;
    }
  }
  const last = words.reduce((m, w) => Math.max(m, w.n), 0);
  return [...blocks.values()]
    .map((s) => ({
      ...s,
      to: Math.max(s.from, Math.min(s.to, last)),
      rate: rate(s.correct, s.total),
    }))
    .sort((a, b) => a.from - b.from);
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

export interface GroupStats extends Tally {
  /** 解いたことのある単語の数 */
  tried: number;
  /** その中の単語の数 */
  size: number;
}

/** 単語の番号の集まりについての集計（テスト・小テストごとの統計に使う） */
export function statsForWords(
  attempts: readonly VocabAttempt[],
  words: readonly number[],
): GroupStats {
  const ids = new Set(words.map(String));
  const hit = attempts.filter((a) => ids.has(a.questionId));
  return {
    ...tally(hit),
    tried: new Set(hit.map((a) => a.questionId)).size,
    size: ids.size,
  };
}

export interface TestStats extends GroupStats {
  test: CocetTest;
  quizzes: (GroupStats & { quiz: CocetQuiz })[];
}

/** COCET のテストごと、小テストごとの集計（仕様書 13.6・9.6） */
export function statsByTest(
  attempts: readonly VocabAttempt[],
  tests: readonly CocetTest[],
): TestStats[] {
  return tests.map((test) => ({
    test,
    ...statsForWords(attempts, cocetTestWords(test, null)),
    quizzes: test.quizzes.map((q) => ({
      quiz: q,
      ...statsForWords(attempts, q.words),
    })),
  }));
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
 * 小テストごとの「覚えた」の行。テストから選んでいるときは、選んだ小テストをテストごとに区切る。
 * 番号で選んでいるときは、範囲を25語（200語より多ければ100語）ずつに区切る
 */
export function vocabSections(
  words: readonly Word[],
  tests: readonly CocetTest[],
  picks: TestPicks | null,
  tried: ReadonlySet<string>,
  review: ReadonlyMap<WordId, unknown>,
): GroupSection[] {
  const inRange = new Set(words.map((w) => w.n));
  const row = (key: string, label: string, ns: number[], sub?: string) => {
    const ids = ns.filter((n) => inRange.has(n)).map(String);
    return {
      key,
      label,
      ...(sub ? { sub } : {}),
      ids,
      progress: progressOf(ids, tried, review),
    };
  };
  if (tests.length > 0 && picks) {
    return tests.map((t) => {
      const on = picks[t.id];
      return {
        key: t.id,
        title: testLabel(t),
        rows: t.quizzes
          .filter((q) => !on || on.includes(q.name))
          .map((q) =>
            row(
              `${t.id}/${q.name}`,
              `第${q.name}回`,
              q.words,
              [shortDate(q.date), formatWordList(q.words)]
                .filter(Boolean)
                .join("・"),
            ),
          ),
      };
    });
  }
  const ns = words.map((w) => w.n);
  const size = ns.length > 200 ? 100 : 25;
  return [
    {
      key: "range",
      title: null,
      rows: chunk(ns, size).map((part) => {
        const label = `${part[0]}〜${part[part.length - 1]}`;
        return row(label, label, part);
      }),
    },
  ];
}

/** "2026-12-08" → "12/8"（日付がなければ空） */
function shortDate(date: string | undefined): string {
  if (!date) return "";
  const [, m, d] = date.split("-");
  return `${Number(m)}/${Number(d)}`;
}
