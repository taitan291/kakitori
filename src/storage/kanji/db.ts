import type { Attempt, Session } from "../../domain/types";
import { sanitizeDraft, type Draft } from "../draft";
import { historyDB } from "../history-db";

/** 漢字の記録の IndexedDB */
export const kanjiDB = historyDB<Session, Attempt, Draft>(
  "kanji-study",
  sanitizeDraft,
);
