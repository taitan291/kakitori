import { pickRandom } from "../../domain/picker";
import { formatWordList } from "../../domain/tests";
import { needsSentence, type VocabMode } from "../../domain/vocab/modes";
import { EXAM_SIZE, type VocabPaper } from "../../domain/vocab/paper";
import type { VocabRange } from "../../domain/vocab/records";
import { blankInfo, type Word } from "../../domain/vocab/words";
import { launcher } from "../../state/launcher.svelte";
import { makeSheet } from "./sheet-make";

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

/** 出す問題の数。小テスト形式は問題数の設定に関係なく10問（足りなければ全部。仕様書 13.4） */
export const countFor = (mode: VocabMode, count: number) =>
  mode === "exam" ? EXAM_SIZE : count;

/** 選んだ単語の説明（例: "351〜425"、"351〜375, 401〜425"）。細かく分かれているときは語数だけ */
export function poolLabel(range: VocabRange, pool: readonly number[] | null) {
  if (!pool) return `${range.from}〜${range.to}`;
  const text = formatWordList(pool);
  return text.split(", ").length <= 2 ? text : `選んだ${pool.length}語`;
}

/**
 * テストを始める。小テスト形式なら紙面も作る（仕様書 13.4.1）。
 * pool は選んだ単語の番号（範囲のすべてなら null）。
 * subtitle は紙面の見出しの下に出す範囲（省けば番号の範囲）
 */
export async function launchPaper(
  paper: VocabPaper,
  range: VocabRange,
  review: boolean,
  pool: number[] | null,
  subtitle = poolLabel(range, pool).replace(/^\d/, "No.$&"),
) {
  const sheet = paper.mode === "exam" ? await makeSheet(paper, subtitle) : null;
  await launcher.launchVocab(paper, range, review, sheet, pool);
}
