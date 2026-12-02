import {
  EMPTY_TEST_INDEX,
  parseTestIndex,
  type TestIndex,
} from "../domain/tests";
import { readLocal, writeLocal } from "../storage/local";
import { fetchData } from "./fetch-data";

let loading: Promise<TestIndex> | null = null;

/**
 * テストの一覧（public/data/tests.json、仕様書 9.6）を読む。漢字と英単語で1回だけ取る。
 * 読めなくても、テストを選ばずに全部の問題で動くようにする。
 */
export function loadTestIndex(): Promise<TestIndex> {
  loading ??= (async () => {
    try {
      return parseTestIndex(await fetchData("/data/tests.json"));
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
  return readLocal(key) || null;
}

export function saveChoice(key: string, value: string | null) {
  writeLocal(key, value || null);
}
