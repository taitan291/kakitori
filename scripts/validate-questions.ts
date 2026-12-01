/** 問題データの検査（設計計画書 5.5）。ビルド前とCIで実行する。 */
import { readFileSync } from "node:fs";
import { parseQuestions } from "../src/domain/questions.ts";
import { parseWords } from "../src/domain/vocab/words.ts";

function read(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    console.error(`${path} を JSON として読めません: ${(e as Error).message}`);
    process.exit(1);
  }
}

function report(path: string, count: number, unit: string, errors: string[]) {
  if (errors.length > 0) {
    console.error(`${path}: ${errors.length} 件のエラー`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`${path}: ${count} ${unit} OK`);
}

// 引数を1つ渡したときは、漢字の問題データ（.json）か英単語（vocab を含む名前）として検査する
const arg = process.argv[2];
const targets = arg
  ? [arg]
  : ["public/data/questions.json", "public/data/vocab.json"];
for (const path of targets) {
  if (/vocab/.test(path)) {
    const { words, errors } = parseWords(read(path));
    report(path, words.length, "語", errors);
  } else {
    const { questions, errors } = parseQuestions(read(path));
    report(path, questions.length, "問", errors);
  }
}
