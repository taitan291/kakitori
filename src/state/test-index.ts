import {
  EMPTY_TEST_INDEX,
  parseTestIndex,
  type TestIndex,
} from "../domain/tests";

let loading: Promise<TestIndex> | null = null;

/**
 * テストの一覧（public/data/tests.json、仕様書 9.6）を読む。漢字と英単語で1回だけ取る。
 * 読めなくても、テストを選ばずに全部の問題で動くようにする。
 */
export function loadTestIndex(): Promise<TestIndex> {
  loading ??= (async () => {
    try {
      const res = await fetch("/data/tests.json", {
        credentials: "same-origin",
        cache: "no-cache",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseTestIndex(await res.json());
    } catch (e) {
      console.warn("テストの一覧を読めません", e);
      loading = null;
      return EMPTY_TEST_INDEX;
    }
  })();
  return loading;
}

/** 選んだテストを端末ごとに覚える（localStorage）。null は「すべて」 */
export function loadChoice(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) || null;
  } catch {
    return null;
  }
}

export function saveChoice(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // 保存できなくても動かす
  }
}
