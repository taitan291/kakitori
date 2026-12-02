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

export interface RoundGroup {
  /** その回が入っている漢字のテスト。どのテストにもない回は null */
  test: KanjiTest | null;
  /** 回の番号（昇順） */
  rounds: number[];
}

/**
 * 回を定期テストごとに分ける（出題範囲・一覧で、テストごとに区切って並べるのに使う）。
 * 古いテストから順に並べ、どのテストにもない回は最後にまとめる。回のないテストは出さない。
 */
export function groupRoundsByTest(
  rounds: readonly number[],
  tests: readonly KanjiTest[],
): RoundGroup[] {
  const left = new Set(rounds);
  const groups: RoundGroup[] = [];
  for (const test of [...tests].sort((a, b) => compareTests(b, a))) {
    const mine = test.rounds.filter((r) => left.has(r)).sort((a, b) => a - b);
    for (const r of mine) left.delete(r);
    if (mine.length > 0) groups.push({ test, rounds: mine });
  }
  if (left.size > 0)
    groups.push({ test: null, rounds: [...left].sort((a, b) => a - b) });
  return groups;
}

/**
 * 英単語の範囲を定期テストで決めるときに選んだもの（テストID → 小テストの回。null はそのテストのすべて）。
 * 入っていないテストは選んでいない。いくつかのテストをまたいで選べる。
 */
export type TestPicks = Readonly<Record<string, readonly string[] | null>>;

/** 保存してあった TestPicks を読む。形が違えば null */
export function parseTestPicks(v: unknown): TestPicks | null {
  if (!isObj(v)) return null;
  const out: Record<string, string[] | null> = {};
  for (const [id, q] of Object.entries(v)) {
    if (q === null) out[id] = null;
    else if (Array.isArray(q) && q.every((x) => typeof x === "string"))
      out[id] = [...q];
  }
  return out;
}

/** 選んだテスト・小テストの単語の番号（昇順・重複なし）。一覧にないテストは無視する */
export function pickedWords(
  tests: readonly CocetTest[],
  picks: TestPicks,
): number[] {
  const set = new Set<number>();
  for (const t of tests) {
    if (!(t.id in picks)) continue;
    for (const n of cocetTestWords(t, picks[t.id] ?? null)) set.add(n);
  }
  return [...set].sort((a, b) => a - b);
}

/** 選んだテストのうち、一覧にあって小テストが1つ以上選ばれているもの（一覧の順） */
export function pickedTests(
  tests: readonly CocetTest[],
  picks: TestPicks,
): CocetTest[] {
  return tests.filter(
    (t) =>
      t.id in picks &&
      t.quizzes.some((q) => {
        const on = picks[t.id];
        return !on || on.includes(q.name);
      }),
  );
}

/** 小テストを1つ選ぶ・外す。そのテストの小テストがすべて選ばれたら null、1つもなければテストごと外す */
export function toggleQuizPick(
  picks: TestPicks,
  test: CocetTest,
  name: string,
): TestPicks {
  const all = test.quizzes.map((q) => q.name);
  const cur = test.id in picks ? (picks[test.id] ?? all) : [];
  const next = all.filter((n) =>
    n === name ? !cur.includes(n) : cur.includes(n),
  );
  return setTestPick(picks, test, next.length === all.length ? null : next);
}

/** テストの選び方を変える（undefined か空の配列はテストごと外す） */
export function setTestPick(
  picks: TestPicks,
  test: CocetTest,
  quizzes: readonly string[] | null | undefined,
): TestPicks {
  const rest = Object.fromEntries(
    Object.entries(picks).filter(([id]) => id !== test.id),
  );
  if (quizzes === undefined || (quizzes && quizzes.length === 0)) return rest;
  return { ...rest, [test.id]: quizzes };
}

/** 範囲の説明（例: "2026年 2年 後期期末、2026年 2年 後期中間 第1回（12月8日）"） */
export function picksLabel(
  tests: readonly CocetTest[],
  picks: TestPicks,
): string {
  return pickedTests(tests, picks)
    .map((t) => {
      const on = picks[t.id];
      const names = t.quizzes.filter((q) => !on || on.includes(q.name));
      return names.length === t.quizzes.length
        ? testLabel(t)
        : `${testLabel(t)} ${names.map(quizLabel).join("・")}`;
    })
    .join("、");
}
