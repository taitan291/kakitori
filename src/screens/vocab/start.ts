import { pickRandom } from "../../domain/picker";
import {
  needsSentence,
  type TestMode,
  type VocabMode,
} from "../../domain/vocab/modes";
import {
  EXAM_SIZE,
  buildPaper,
  type VocabPaper,
} from "../../domain/vocab/paper";
import type { VocabRange } from "../../domain/vocab/records";
import { blankInfo, type Word } from "../../domain/vocab/words";

/** 出題の対象になる単語（範囲・復習リスト・例文の有無で絞る） */
export function candidateWords(
  words: readonly Word[],
  mode: VocabMode,
  review: { has(id: string): boolean } | null,
): Word[] {
  return words.filter(
    (w) =>
      (!review || review.has(String(w.n))) &&
      (!needsSentence(mode) || blankInfo(w) !== null),
  );
}

/** count 語をランダムに選ぶ（0 はすべて）。順番もランダム */
export function pickWords(candidates: readonly Word[], count: number): Word[] {
  const byN = new Map(candidates.map((w) => [String(w.n), w]));
  const ids = pickRandom(
    [...byN.keys()],
    count > 0 ? count : candidates.length,
    Math.random,
  );
  return ids.map((id) => byN.get(id)!);
}

export type { VocabRange };

/**
 * テストの1回分を作る（仕様書 13.4）。candidates は candidateWords の結果。
 * 小テスト形式は問題数の設定に関係なく10問（足りなければ全部）、A・B・C はそれぞれ count 問
 */
export function makePaper(
  mode: TestMode,
  candidates: readonly Word[],
  count: number,
  rangeWords: readonly Word[],
  allWords: readonly Word[],
): VocabPaper {
  const picked = pickWords(candidates, mode === "exam" ? EXAM_SIZE : count);
  return buildPaper(mode, picked, rangeWords, allWords, Math.random);
}
