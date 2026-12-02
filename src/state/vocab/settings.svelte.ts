import type { VocabRange } from "../../domain/vocab/records";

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
  /** 範囲をテストで決めるときのテストID（仕様書 9.6）。null は番号で指定 */
  test: string | null;
  /** そのテストで選んだ小テスト。null はすべて */
  quizzes: string[] | null;
}

const KEY = "kanji-study:vocab-settings";
const DEFAULTS: VocabSettings = {
  range: null,
  count: 0,
  target: "all",
  writeInput: "ink",
  test: null,
  quizzes: null,
};

export function loadVocabSettings(
  storage: Storage | undefined = globalThis.localStorage,
): VocabSettings {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const v = JSON.parse(raw) as Record<string, unknown>;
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
      test: typeof v.test === "string" && v.test ? v.test : null,
      quizzes:
        Array.isArray(v.quizzes) &&
        v.quizzes.every((q) => typeof q === "string")
          ? v.quizzes
          : null,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

class VocabSettingsState {
  value = $state<VocabSettings>(loadVocabSettings());

  update(patch: Partial<VocabSettings>) {
    this.value = { ...this.value, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify($state.snapshot(this.value)));
    } catch {
      // 保存できなくても動かす
    }
  }
}

export const vocabSettings = new VocabSettingsState();
