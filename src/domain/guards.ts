/** 読み込んだ値（JSON・保存したデータ）の形を確かめる小さな関数 */

/** 配列でないオブジェクト */
export const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** 空でない文字列 */
export const isStr = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0;

/** 整数だけの配列 */
export const isIntList = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((n) => Number.isInteger(n));
