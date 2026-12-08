/** 正答率（0〜1）を「75%」のように表す */
export function formatRate(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

/**
 * 復習リストの内訳（連続正解 0回・1回…の件数）を、外れるまであと何回の正解が要るかで表す。
 * 例: [2, 0, 1] →「あと3回 2件 ／ あと2回 0件 ／ あと1回 1件」。
 * 項目の中は改行しないように、回と件数の間は改行しない空白（U+00A0）にする（表示側で break-keep と組み合わせる）
 */
export function formatRemaining(breakdown: readonly number[]): string {
  return breakdown
    .map((n, i) => `あと${breakdown.length - i}回\u00a0${n}件`)
    .join(" ／ ");
}
