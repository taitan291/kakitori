/**
 * 統計の大カテゴリで選んだもの（テストID か "all"）。null はまだ選んでいない（最後に解いたテスト）。
 * アプリを開いている間だけ覚える（2026-12-21〜）
 */
export const statsScope = $state<{
  kanji: string | null;
  vocab: string | null;
}>({ kanji: null, vocab: null });

/** 「すべて」の値 */
export const ALL_TESTS = "all";
