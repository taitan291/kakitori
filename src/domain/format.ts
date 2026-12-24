/** catch した値を、画面に出す言葉にする */
export const errorText = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

/** 正答率（0〜1）を「75%」のように表す */
export function formatRate(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

/**
 * 復習リストの内訳（連続正解 0回・1回…の件数）を、外れるまであと何回の正解が要るかで表す。
 * 0件の回数は出さない。例: [2, 0, 1] →「あと3回 2件 ／ あと1回 1件」。
 * 項目の中は改行しないように、回と件数の間は改行しない空白（U+00A0）にする（表示側で break-keep と組み合わせる）
 */
export function formatRemaining(breakdown: readonly number[]): string {
  return breakdown
    .map((n, i) => (n ? `あと${breakdown.length - i}回\u00a0${n}件` : ""))
    .filter(Boolean)
    .join(" ／ ");
}

/** 未記入の問題（0 からの位置）を、確認の窓に出す言葉にする。多いときは初めの3つと数だけ */
export function formatBlanks(blanks: readonly number[], total: number): string {
  if (blanks.length === total && total > 1) return "まだ1問も書いていません。";
  const names = (list: readonly number[]) =>
    list.map((i) => `${i + 1}問目`).join("、");
  return blanks.length <= 5
    ? `${names(blanks)}が未記入です。`
    : `${names(blanks.slice(0, 3))}など、${blanks.length}問が未記入です。`;
}
