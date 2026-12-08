/**
 * 問題データのリポジトリ（kakitori-data）のファイルから、サイトで読むデータを作る（仕様書 9.6）。
 *
 *   kanji/<テストID>/kanji.json  →  public/data/questions.json（全テストをまとめたもの。形は仕様書 9.2）
 *   coset/coset.csv              →  public/data/vocab.json（形は仕様書 13.2）
 *   coset/<テストID>.json         ┐
 *   kanji/ のテストの一覧         ┴→  public/data/tests.json（TestIndex）
 *
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { isObj } from "../../src/domain/guards";
import { parseQuestions } from "../../src/domain/kanji/questions";
import {
  compareTests,
  isDate,
  parseTestId,
  parseWordList,
  type CocetQuiz,
  type CocetTest,
  type KanjiTest,
  type TestIndex,
} from "../../src/domain/tests";
import { parseWords, type Word } from "../../src/domain/vocab/words";

export const COCET_CSV = "coset/coset.csv";

export interface BuiltData {
  questions: Record<string, Record<string, unknown>>;
  vocab: Word[];
  index: TestIndex;
  errors: string[];
}

/** 使うファイルか（kanji/<ID>/kanji.json、coset/coset.csv、coset/<ID>.json） */
export function isDataPath(path: string): boolean {
  return (
    /^kanji\/[^/]+\/kanji\.json$/.test(path) ||
    path === COCET_CSV ||
    /^coset\/[^/]+\.json$/.test(path)
  );
}

/** CSV を読む（RFC 4180。"" で囲んだ中のカンマ・改行・"" に対応） */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

/** CSV に書き出す（vocab.json から coset.csv を作るときに使う） */
export function toCsv(rows: readonly (readonly string[])[]): string {
  const cell = (v: string) =>
    /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  return rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";
}

export const CSV_COLUMNS = [
  "n",
  "en",
  "ja",
  "ex",
  "exja",
  "form",
  "ipa",
] as const;
/** なくてもよい列 */
const OPTIONAL_COLUMNS: readonly string[] = ["form", "ipa"];

/** coset.csv（1行目は見出し n,en,ja,ex,exja,form,ipa。form・ipa はなくてよい）を単語の一覧にする */
export function parseCocetCsv(text: string): {
  words: Word[];
  errors: string[];
} {
  const rows = parseCsv(text);
  const header = rows[0]?.map((h) => h.trim()) ?? [];
  const missing = CSV_COLUMNS.filter(
    (c) => !OPTIONAL_COLUMNS.includes(c) && !header.includes(c),
  );
  if (missing.length > 0)
    return {
      words: [],
      errors: [
        `${COCET_CSV}: 1行目の見出しに ${missing.join(", ")} がありません`,
      ],
    };
  const raw = rows.slice(1).map((r) => {
    const o: Record<string, string | number> = {};
    header.forEach((h, i) => (o[h] = r[i] ?? ""));
    const n = String(o.n ?? "").trim();
    o.n = /^\d+$/.test(n) ? Number(n) : n;
    return o;
  });
  const { words, errors } = parseWords(raw);
  return { words, errors: errors.map((e) => `${COCET_CSV}: ${e}`) };
}

/**
 * coset/<テストID>.json（{"小テストの回": "1-100" か [番号, ...]}）を小テストの一覧にする。
 * 回は数字なら数の順に並べる。
 */
export function parseCocetTestJson(
  path: string,
  raw: unknown,
  known: ReadonlySet<number>,
): { quizzes: CocetQuiz[]; errors: string[] } {
  const errors: string[] = [];
  const quizzes: CocetQuiz[] = [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return {
      quizzes,
      errors: [`${path}: オブジェクト（{"1": "1-100"} の形）ではありません`],
    };
  for (const [name, entry] of Object.entries(raw as Record<string, unknown>)) {
    // {"date": "2026-12-08", "words": "351-375"} の形なら日付も持つ
    let date: string | undefined;
    let v = entry;
    if (isObj(entry)) {
      if (entry.date !== undefined) {
        if (!isDate(entry.date)) {
          errors.push(
            `${path}: 小テスト「${name}」の date は "2026-12-08" の形で書いてください`,
          );
          continue;
        }
        date = entry.date;
      }
      v = entry.words;
    }
    let words: number[];
    if (typeof v === "string") {
      const r = parseWordList(v);
      if (!r.ok) {
        errors.push(`${path}: 小テスト「${name}」: ${r.error}`);
        continue;
      }
      words = r.words;
    } else if (
      Array.isArray(v) &&
      v.every((n) => Number.isInteger(n) && n >= 1)
    ) {
      words = [...new Set(v as number[])].sort((a, b) => a - b);
    } else {
      errors.push(
        `${path}: 小テスト「${name}」の番号は "1-100" か番号の配列で書いてください`,
      );
      continue;
    }
    const unknown = words.filter((n) => !known.has(n));
    if (unknown.length > 0) {
      errors.push(
        `${path}: 小テスト「${name}」の番号 ${unknown.slice(0, 5).join(", ")}${unknown.length > 5 ? " など" : ""} が ${COCET_CSV} にありません`,
      );
      continue;
    }
    if (words.length === 0) {
      errors.push(`${path}: 小テスト「${name}」に番号がありません`);
      continue;
    }
    quizzes.push(date ? { name, date, words } : { name, words });
  }
  const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : Infinity);
  quizzes.sort(
    (a, b) => num(a.name) - num(b.name) || a.name.localeCompare(b.name),
  );
  if (quizzes.length === 0 && errors.length === 0)
    errors.push(`${path}: 小テストがありません`);
  return { quizzes, errors };
}

function readJson(path: string, text: string, errors: string[]): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    errors.push(`${path}: JSON として読めません（${(e as Error).message}）`);
    return undefined;
  }
}

/**
 * 問題データのリポジトリのファイル（パス → 中身）から、サイトのデータを作って検査する。
 * errors が空でなければ、ビルドを止める。
 */
export function buildData(files: ReadonlyMap<string, string>): BuiltData {
  const errors: string[] = [];
  const questions: BuiltData["questions"] = {};
  const owner = new Map<string, string>();
  const kanji: KanjiTest[] = [];
  const coset: CocetTest[] = [];

  const paths = [...files.keys()].filter(isDataPath).sort();
  for (const path of paths.filter((p) => p.startsWith("kanji/"))) {
    const id = path.split("/")[1] ?? "";
    const info = parseTestId(id);
    if (!info) {
      errors.push(
        `${path}: フォルダー名「${id}」が「年-学年-定期テスト」の形ではありません`,
      );
      continue;
    }
    const raw = readJson(path, files.get(path) ?? "", errors);
    if (raw === undefined) continue;
    const parsed = parseQuestions(raw);
    errors.push(...parsed.errors.map((e) => `${path}: ${e}`));
    if (parsed.errors.length > 0) continue;
    const rounds = [...new Set(parsed.questions.map((q) => q.round))];
    if (rounds.length === 0) {
      errors.push(`${path}: 問題がありません`);
      continue;
    }
    let clash = false;
    for (const r of rounds) {
      const other = owner.get(String(r));
      if (other) {
        errors.push(
          `${path}: 第${r}回が ${other} にもあります（問題IDは「回-番号」なので、回はテストをまたいで重ならないようにしてください）`,
        );
        clash = true;
      }
    }
    if (clash) continue;
    for (const [round, items] of Object.entries(
      raw as Record<string, Record<string, unknown>>,
    )) {
      owner.set(round, id);
      questions[round] = items;
    }
    kanji.push({ ...info, rounds: rounds.sort((a, b) => a - b) });
  }
  if (kanji.length === 0 && errors.length === 0)
    errors.push("kanji/<テストID>/kanji.json が1つもありません");

  const csv = files.get(COCET_CSV);
  let vocab: Word[] = [];
  if (csv === undefined) errors.push(`${COCET_CSV} がありません`);
  else {
    const r = parseCocetCsv(csv);
    vocab = r.words;
    errors.push(...r.errors);
  }
  const known = new Set(vocab.map((w) => w.n));
  for (const path of paths.filter(
    (p) => p.startsWith("coset/") && p.endsWith(".json"),
  )) {
    const id = path.slice("coset/".length, -".json".length);
    const info = parseTestId(id);
    if (!info) {
      errors.push(
        `${path}: ファイル名「${id}」が「年-学年-定期テスト」の形ではありません`,
      );
      continue;
    }
    const raw = readJson(path, files.get(path) ?? "", errors);
    if (raw === undefined) continue;
    const r = parseCocetTestJson(path, raw, known);
    errors.push(...r.errors);
    if (r.quizzes.length > 0) coset.push({ ...info, quizzes: r.quizzes });
  }

  kanji.sort(compareTests);
  coset.sort(compareTests);
  return { questions, vocab, index: { kanji, coset }, errors };
}

/** フォルダーの中の、使うファイルを読む */
export function readDataDir(root: string): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (d: string, depth: number) => {
    for (const name of readdirSync(d)) {
      if (name.startsWith(".")) continue;
      const full = join(d, name);
      if (statSync(full).isDirectory()) {
        if (depth < 2) walk(full, depth + 1);
        continue;
      }
      const path = relative(root, full).split(sep).join("/").normalize("NFC");
      if (isDataPath(path)) files.set(path, readFileSync(full, "utf8"));
    }
  };
  walk(root, 0);
  return files;
}
