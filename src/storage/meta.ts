import { readLocal, writeLocal } from "./local";

/** 最後にJSONを書き出した日時など（localStorage） */
const LAST_EXPORT_KEY = "kanji-study:last-export-at";

export function getLastExportAt(
  storage: Storage | undefined = globalThis.localStorage,
): Date | null {
  const v = readLocal(LAST_EXPORT_KEY, storage);
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function setLastExportAt(
  date: Date,
  storage: Storage | undefined = globalThis.localStorage,
): void {
  writeLocal(LAST_EXPORT_KEY, date.toISOString(), storage);
}
