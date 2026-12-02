/**
 * 定期テストごとのデータ（仕様書 9.6）。
 *
 * 問題データのリポジトリ（kakitori-data）では、テストごとにファイルを分けている。
 *   - kanji/<テストID>/kanji.json … そのテストに出る漢字（形は仕様書 9.2）
 *   - coset/coset.csv             … COCET の一覧（全単語）
 *   - coset/<テストID>.json       … そのテストに出る COCET の小テストと単語の番号
 *
 * テストIDは「年-学年-定期テスト」（例: 2026-2-2E）。
 * ビルドのときに public/data/tests.json（この TestIndex）を作り、画面でテストを選べるようにする。
 */

import { isIntList, isObj } from "./guards";

export interface TestInfo {
  /** テストID（例: "2026-2-2E"） */
  id: string;
  /** 年（例: 2026） */
  year: number;
  /** 学年（例: 2） */
  grade: number;
  /** 定期テストの略号（例: "2E" = 後期期末） */
  term: string;
}

/** 漢字のテスト。問題は回の番号で決まる（問題IDはテストをまたいで同じ「回-番号」） */
export interface KanjiTest extends TestInfo {
  rounds: number[];
}

/** COCET の小テスト */
export interface CocetQuiz {
  /** 小テストの回（"1" なら第1回） */
  name: string;
  /** 小テストの日付（YYYY-MM-DD）。なくてもよい */
  date?: string;
  /** 単語の番号（昇順） */
  words: number[];
}

/** COCET のテスト。いくつかの小テストをまとめたもの */
export interface CocetTest extends TestInfo {
  quizzes: CocetQuiz[];
}

export interface TestIndex {
  kanji: KanjiTest[];
  coset: CocetTest[];
}

export const EMPTY_TEST_INDEX: TestIndex = { kanji: [], coset: [] };

const TEST_ID = /^(\d{4})-(\d{1,2})-([^\s/\\.-][^\s/\\-]*)$/u;

/** テストID（年-学年-テスト）を読む。形が違えば null */
export function parseTestId(id: string): TestInfo | null {
  const m = TEST_ID.exec(id);
  if (!m) return null;
  return { id, year: Number(m[1]), grade: Number(m[2]), term: m[3] ?? "" };
}

/** 定期テストの略号の読み方。ここにないものはそのまま表示する */
export const TERM_NAMES: Record<string, string> = {
  "1M": "前期中間",
  "1E": "前期期末",
  "2M": "後期中間",
  "2E": "後期期末",
};

/** 1年の中での定期テストの順番 */
const TERM_ORDER = ["前期中間", "前期期末", "後期中間", "後期期末"];

export function termName(term: string): string {
  return TERM_NAMES[term] ?? term;
}

/** 画面に出すテストの名前（例: "2026年 2年 後期期末"） */
export function testLabel(t: TestInfo): string {
  return `${t.year}年 ${t.grade}年 ${termName(t.term)}`;
}

function termRank(term: string): number {
  const i = TERM_ORDER.indexOf(termName(term));
  return i < 0 ? TERM_ORDER.length : i;
}

/** 新しいテストが先になるように並べる比較関数（年、学年、定期テストの順） */
export function compareTests(a: TestInfo, b: TestInfo): number {
  return (
    b.year - a.year ||
    b.grade - a.grade ||
    termRank(b.term) - termRank(a.term) ||
    (a.term < b.term ? -1 : a.term > b.term ? 1 : 0)
  );
}

export type WordListResult =
  { ok: true; words: number[] } | { ok: false; error: string };

/**
 * 単語の番号の指定（例: "1-50, 61, 70〜80"）を番号の一覧にする。
 * 全角の数字・記号も受け付ける。並びは昇順で重複なし。
 */
export function parseWordList(spec: string): WordListResult {
  const text = spec.normalize("NFKC").trim();
  if (!text) return { ok: false, error: "番号がありません" };
  const out = new Set<number>();
  for (const raw of text.split(/[,、\s]+/)) {
    const part = raw.trim();
    if (!part) continue;
    const m = /^(\d+)(?:[-~〜](\d+))?$/.exec(part);
    if (!m) return { ok: false, error: `番号の書き方が違います: "${part}"` };
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    if (from < 1 || to < from)
      return { ok: false, error: `番号の範囲が違います: "${part}"` };
    for (let n = from; n <= to; n++) out.add(n);
  }
  return { ok: true, words: [...out].sort((a, b) => a - b) };
}

function info(v: Record<string, unknown>): TestInfo | null {
  return typeof v.id === "string" ? parseTestId(v.id) : null;
}

/** tests.json を読む。壊れている項目は除く（画面で使う。検査はビルドで済んでいる） */
export function parseTestIndex(raw: unknown): TestIndex {
  if (!isObj(raw)) return { kanji: [], coset: [] };
  const kanji: KanjiTest[] = [];
  const coset: CocetTest[] = [];
  for (const v of Array.isArray(raw.kanji) ? raw.kanji : []) {
    if (!isObj(v)) continue;
    const t = info(v);
    if (t && isIntList(v.rounds)) kanji.push({ ...t, rounds: v.rounds });
  }
  for (const v of Array.isArray(raw.coset) ? raw.coset : []) {
    if (!isObj(v) || !Array.isArray(v.quizzes)) continue;
    const t = info(v);
    if (!t) continue;
    const quizzes = v.quizzes.flatMap((q): CocetQuiz[] =>
      isObj(q) && typeof q.name === "string" && isIntList(q.words)
        ? [
            {
              name: q.name,
              words: q.words,
              ...(isDate(q.date) ? { date: q.date } : {}),
            },
          ]
        : [],
    );
    coset.push({ ...t, quizzes });
  }
  kanji.sort(compareTests);
  coset.sort(compareTests);
  return { kanji, coset };
}

/** COCET のテストで選んだ小テストの単語の番号（昇順）。quizzes が null ならすべての小テスト */
export function cocetTestWords(
  test: CocetTest,
  quizzes: readonly string[] | null,
): number[] {
  const set = new Set<number>();
  for (const q of test.quizzes)
    if (!quizzes || quizzes.includes(q.name))
      for (const n of q.words) set.add(n);
  return [...set].sort((a, b) => a - b);
}

/** 日付（YYYY-MM-DD）として正しいか */
export function isDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
}

/** 小テストの名前（例: "第1回（12月8日）"）。回が数字でなければそのまま */
export function quizLabel(q: Pick<CocetQuiz, "name" | "date">): string {
  const name = /^\d+$/.test(q.name) ? `第${q.name}回` : q.name;
  if (!q.date) return name;
  const [, m, d] = q.date.split("-").map(Number);
  return `${name}（${m}月${d}日）`;
}

/** 番号の一覧を短く書く（例: [1,2,3,5] → "1〜3, 5"） */
export function formatWordList(words: readonly number[]): string {
  const parts: string[] = [];
  const sorted = [...words].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
    parts.push(i === j ? `${sorted[i]}` : `${sorted[i]}〜${sorted[j]}`);
    i = j + 1;
  }
  return parts.join(", ");
}
