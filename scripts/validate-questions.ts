/**
 * 問題データの検査（設計計画書 5.5）。ビルド前とCIで実行する。
 *
 *   npx tsx scripts/validate-questions.ts                      … public/data/ の3つのファイル
 *   npx tsx scripts/validate-questions.ts ../kakitori-data  … 問題データのリポジトリのフォルダー
 */
import { readFileSync, statSync } from "node:fs";
import { parseQuestions } from "../src/domain/kanji/questions.ts";
import { parseTestIndex } from "../src/domain/tests.ts";
import { parseWords } from "../src/domain/vocab/words.ts";
import { buildData, readDataDir } from "./lib/data-layout.ts";

function read(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    console.error(`${path} を JSON として読めません: ${(e as Error).message}`);
    process.exit(1);
  }
}

function report(path: string, summary: string, errors: string[]) {
  if (errors.length > 0) {
    console.error(`${path}: ${errors.length} 件のエラー`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`${path}: ${summary} OK`);
}

const arg = process.argv[2];
if (arg && statSync(arg).isDirectory()) {
  const { questions, vocab, index, errors } = buildData(readDataDir(arg));
  const nq = Object.values(questions).reduce(
    (n, r) => n + Object.keys(r).length,
    0,
  );
  report(
    arg,
    `漢字 ${nq} 問（テスト ${index.kanji.length} 個）、英単語 ${vocab.length} 語（テスト ${index.coset.length} 個）`,
    errors,
  );
} else {
  const dir = "public/data";
  const q = parseQuestions(read(`${dir}/questions.json`));
  report(`${dir}/questions.json`, `${q.questions.length} 問`, q.errors);
  const w = parseWords(read(`${dir}/vocab.json`));
  report(`${dir}/vocab.json`, `${w.words.length} 語`, w.errors);
  const index = parseTestIndex(read(`${dir}/tests.json`));
  const rounds = new Set(q.questions.map((x) => x.round));
  const ns = new Set(w.words.map((x) => x.n));
  const errors = [
    ...index.kanji.flatMap((t) =>
      t.rounds
        .filter((r) => !rounds.has(r))
        .map((r) => `${t.id}: 第${r}回の問題がありません`),
    ),
    ...index.coset.flatMap((t) =>
      t.quizzes.flatMap((z) =>
        z.words
          .filter((n) => !ns.has(n))
          .map((n) => `${t.id} 小テスト${z.name}: ${n}番の単語がありません`),
      ),
    ),
  ];
  report(
    `${dir}/tests.json`,
    `漢字のテスト ${index.kanji.length} 個、英単語のテスト ${index.coset.length} 個`,
    errors,
  );
}
