import type { VocabAttempt, VocabSession } from "../../domain/vocab/records";
import { historyDB } from "../history-db";
import { sanitizeVocabDraft, type VocabDraft } from "./draft";

/** 英単語の記録の IndexedDB（仕様書 13.5）。漢字とは分けて、漢字の版を上げずに済むようにする */
export const vocabDB = historyDB<VocabSession, VocabAttempt, VocabDraft>(
  "kanji-study-vocab",
  sanitizeVocabDraft,
);
