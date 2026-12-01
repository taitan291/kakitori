import { pickRandom } from "../../domain/picker";
import { needsSentence, type VocabMode } from "../../domain/vocab/modes";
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
