import { cocetTestWords, type CocetTest } from "../tests";
import { sortAttempts } from "../review";
import type { SortDir } from "../stats";
import { VOCAB_MODES, type VocabMode } from "./modes";
import type { VocabAttempt } from "./records";
import type { Word, WordId } from "./words";

/** 英単語の統計（仕様書 13.6） */
export interface WordStats {
  questionId: WordId;
  n: number;
  /** データに無い（消された）単語なら undefined */
  word: Word | undefined;
  total: number;
  correct: number;
  wrong: number;
  /** 正答率（0〜1） */
  rate: number;
  /** ○×の履歴（古い順） */
  history: boolean[];
}

export interface Tally {
  total: number;
  correct: number;
  rate: number;
}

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

const rate = (correct: number, total: number) =>
  total === 0 ? 0 : correct / total;

function tally(attempts: readonly VocabAttempt[]): Tally {
  const correct = attempts.filter((a) => a.correct).length;
  return {
    total: attempts.length,
    correct,
    rate: rate(correct, attempts.length),
  };
}

/** 単語ごとの集計。解答のある単語だけを、番号順で返す */
export function statsByWord(
  attempts: readonly VocabAttempt[],
  words: readonly Word[],
): WordStats[] {
  const byId = new Map(words.map((w) => [String(w.n), w]));
  const map = new Map<WordId, WordStats>();
  for (const a of sortAttempts(attempts)) {
    let s = map.get(a.questionId);
    if (!s) {
      s = {
        questionId: a.questionId,
        n: Number(a.questionId),
        word: byId.get(a.questionId),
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
  return [...map.values()]
    .map((s) => ({ ...s, rate: rate(s.correct, s.total) }))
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

/** 範囲の中の集計（ホーム画面の「これまでに◯語に挑戦・正答率◯%」） */
export function rangeSummary(
  attempts: readonly VocabAttempt[],
  from: number,
  to: number,
): VocabOverall {
  return vocabOverall(
    attempts.filter((a) => {
      const n = Number(a.questionId);
      return n >= from && n <= to;
    }),
  );
}

/**
 * 苦手な単語。minAttempts 回以上解いた単語を、正答率の低い順、
 * 同率なら間違えた回数の多い順に並べる。正答率100%の単語は含めない。
 */
export function weakWords(
  stats: readonly WordStats[],
  minAttempts: number,
): WordStats[] {
  return stats
    .filter((s) => s.total >= minAttempts && s.wrong > 0)
    .sort((a, b) => a.rate - b.rate || b.wrong - a.wrong || a.n - b.n);
}

export type WordSortKey = "n" | "rate" | "correct" | "wrong" | "total";

/** 単語ごとの統計を並べ替える（同じ値どうしは番号順） */
export function sortWordStats(
  items: readonly WordStats[],
  key: WordSortKey,
  dir: SortDir,
): WordStats[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    const d = a[key] - b[key];
    return d !== 0 ? sign * d : a.n - b.n;
  });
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

/** 選んだ単語の中の集計（テストの範囲のときに使う） */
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
  quizzes: (GroupStats & { name: string })[];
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
      name: q.name,
      ...statsForWords(attempts, q.words),
    })),
  }));
}
