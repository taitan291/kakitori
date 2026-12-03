import type { BackupKind } from "../domain/backup";
import { readLocal, writeLocal } from "./local";

/**
 * 最後にJSONを書き出した日時（localStorage）。漢字と英単語で別に持つ。
 * 漢字のキーは、漢字と英単語を一緒に書き出していたころのものをそのまま使う。
 */
const LAST_EXPORT_KEYS: Record<BackupKind, string> = {
  kanji: "kanji-study:last-export-at",
  vocab: "kanji-study:last-export-at:vocab",
};

export function getLastExportAt(
  kind: BackupKind,
  storage: Storage | undefined = globalThis.localStorage,
): Date | null {
  const v = readLocal(LAST_EXPORT_KEYS[kind], storage);
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function setLastExportAt(
  kind: BackupKind,
  date: Date,
  storage: Storage | undefined = globalThis.localStorage,
): void {
  writeLocal(LAST_EXPORT_KEYS[kind], date.toISOString(), storage);
}
