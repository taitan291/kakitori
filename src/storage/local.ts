/**
 * 端末ごとの小さな保存（localStorage）。プライベートモードなどで読めない・保存できないときも、
 * 例外を出さずに「なし」として動かす（tech-debt.md: 保存の失敗の扱いを1か所に）。
 * storage はテストで差し替えるためのもの。
 */
type MaybeStorage = Storage | undefined;
const local = (): MaybeStorage => globalThis.localStorage;

/** 文字列を読む。ない・読めないときは null */
export function readLocal(
  key: string,
  storage: MaybeStorage = local(),
): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** 文字列を保存する。null なら消す。保存できなくても例外は出さない */
export function writeLocal(
  key: string,
  value: string | null,
  storage: MaybeStorage = local(),
): void {
  try {
    if (value === null) storage?.removeItem(key);
    else storage?.setItem(key, value);
  } catch {
    // 保存できなくても動かす
  }
}

/** JSON のオブジェクトを読む。ない・壊れている・オブジェクトでないときは null */
export function readLocalObject(
  key: string,
  storage: MaybeStorage = local(),
): Record<string, unknown> | null {
  const raw = readLocal(key, storage);
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return typeof v === "object" && v !== null && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** JSON にして保存する */
export function writeLocalJson(
  key: string,
  value: unknown,
  storage: MaybeStorage = local(),
): void {
  writeLocal(key, JSON.stringify(value), storage);
}
