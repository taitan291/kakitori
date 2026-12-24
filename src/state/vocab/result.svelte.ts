import type { VocabMode } from "../../domain/vocab/modes";
import type { VocabRange } from "../../domain/vocab/records";

/** 終わった回の結果（結果画面に出す） */
export interface VocabResult {
  mode: VocabMode;
  range: VocabRange;
  /** 選んだ単語の番号（テストの回などで飛び飛びのとき）。null は range のすべて */
  pool: number[] | null;
  review: boolean;
  /** 出した単語の番号（出した順） */
  numbers: number[];
  /** 間違えた単語の番号 */
  wrong: number[];
}

class VocabResultState {
  value = $state.raw<VocabResult | null>(null);
  set(r: VocabResult) {
    this.value = r;
  }
  clear() {
    this.value = null;
  }
}

export const vocabResult = new VocabResultState();
