import { readFileSync } from "node:fs";
import { parseQuestions } from "../../src/domain/kanji/questions";
import type { Attempt, Question } from "../../src/domain/types";
import type { VocabAttempt } from "../../src/domain/vocab/records";
import { buildData, readDataDir } from "../../scripts/lib/data-layout";

export function loadFixtureQuestions(): Question[] {
  return parseQuestions(
    JSON.parse(readFileSync("tests/fixtures/questions-small.json", "utf8")),
  ).questions;
}

/** 見本（example/）をビルドと同じ手順でまとめたもの */
export function loadSampleData() {
  return buildData(readDataDir("example"));
}

let n = 0;
/** 解答記録を作る。sessionNo ごとに1分ずつ時刻を進める */
export function att(
  questionId: string,
  correct: boolean,
  sessionNo: number,
): Attempt {
  n++;
  return {
    id: `a${String(n).padStart(6, "0")}`,
    questionId,
    sessionId: `s${sessionNo}`,
    mode: "normal",
    correct,
    answeredAt: new Date(Date.UTC(2026, 10, 17, 12, sessionNo)).toISOString(),
  };
}

/** 英単語の解答記録を作る */
export const vocabAtt = (
  word: number,
  correct: boolean,
  sessionNo: number,
): VocabAttempt => ({
  ...att(String(word), correct, sessionNo),
  mode: "write",
});
