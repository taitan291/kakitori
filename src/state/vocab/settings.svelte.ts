import { parseTestPicks, type TestPicks } from "../../domain/tests";
import type { VocabRange } from "../../domain/vocab/records";
import { readLocalObject, writeLocalJson } from "../../storage/local";

/** 英単語の端末ごとの設定（localStorage）。JSONの書き出しには含めない */
export interface VocabSettings {
  /** 最後に使った範囲（データを読んだあとに sanitizeVocabRange で直して使う） */
  range: VocabRange | null;
  /** 問題数。0 は「すべて」 */
  count: number;
  /** 出題する単語: 範囲のすべて / 範囲の中の復習リスト */
  target: "all" | "review";
  /** 書き取りで最初に使う答え方（最後に選んだもの） */
  writeInput: "ink" | "type";
  /**
   * 範囲を定期テストで決めるときに選んだテストと小テスト（仕様書 9.6）。null は番号で指定。
   * 前は1つのテストだけを test・quizzes で覚えていたので、それも読む
   */
  picks: TestPicks | null;
}

const KEY = "kanji-study:vocab-settings";
const DEFAULTS: VocabSettings = {
  range: null,
  count: 0,
  target: "all",
  writeInput: "ink",
  picks: null,
};

export function loadVocabSettings(
  storage: Storage | undefined = globalThis.localStorage,
): VocabSettings {
  const v = readLocalObject(KEY, storage);
  if (!v) return { ...DEFAULTS };
  const r = v.range as Record<string, unknown> | null | undefined;
  return {
    range:
      r && Number.isInteger(r.from) && Number.isInteger(r.to)
        ? { from: r.from as number, to: r.to as number }
        : null,
    count:
      typeof v.count === "number" && Number.isFinite(v.count) && v.count >= 0
        ? Math.floor(v.count)
        : DEFAULTS.count,
    target: v.target === "review" ? "review" : "all",
    writeInput: v.writeInput === "type" ? "type" : "ink",
    picks: loadPicks(v),
  };
}

function loadPicks(v: Record<string, unknown>): TestPicks | null {
  if ("picks" in v) return parseTestPicks(v.picks);
  if (typeof v.test !== "string" || !v.test) return null;
  const quizzes =
    Array.isArray(v.quizzes) && v.quizzes.every((q) => typeof q === "string")
      ? v.quizzes
      : null;
  return { [v.test]: quizzes };
}

class VocabSettingsState {
  value = $state<VocabSettings>(loadVocabSettings());

  update(patch: Partial<VocabSettings>) {
    this.value = { ...this.value, ...patch };
    writeLocalJson(KEY, $state.snapshot(this.value));
  }
}

export const vocabSettings = new VocabSettingsState();
