import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { VocabAttempt, VocabSession } from "../../domain/vocab/records";
import type { VocabDraft } from "./drafts-repo";

/**
 * 英単語の IndexedDB（仕様書 13.5）。漢字のデータベース（kanji-study）とは分けて、
 * 漢字の版を上げずに済むようにする。
 */
export const VOCAB_DB_NAME = "kanji-study-vocab";
export const VOCAB_DB_VERSION = 1;

export interface VocabDB extends DBSchema {
  attempts: {
    key: string;
    value: VocabAttempt;
    indexes: { questionId: string; answeredAt: string };
  };
  sessions: { key: string; value: VocabSession };
  draft: { key: string; value: VocabDraft };
}

let dbPromise: Promise<IDBPDatabase<VocabDB>> | null = null;

export function getVocabDB(): Promise<IDBPDatabase<VocabDB>> {
  dbPromise ??= openDB<VocabDB>(VOCAB_DB_NAME, VOCAB_DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const attempts = db.createObjectStore("attempts", { keyPath: "id" });
        attempts.createIndex("questionId", "questionId");
        attempts.createIndex("answeredAt", "answeredAt");
        db.createObjectStore("sessions", { keyPath: "id" });
        db.createObjectStore("draft");
      }
    },
  });
  return dbPromise;
}

/** テスト用: 接続を閉じて作り直せるようにする */
export async function resetVocabDBConnection() {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}
