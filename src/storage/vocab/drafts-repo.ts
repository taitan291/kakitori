import type { VocabRange } from "../../domain/vocab/records";
import { sanitizeDraft, type Draft } from "../kanji/drafts-repo";
import { getVocabDB } from "./db";

export const VOCAB_DRAFT_KEY = "current";

/**
 * 手書きの書き取りの、採点前の回（仕様書 13.4）。同時に1つまで。
 * quiz の mode は「normal（範囲から）/ review（復習リストから）」の意味で使う。
 */
export interface VocabDraft extends Draft {
  range: VocabRange;
  /** 各問題の答え方（手書き / キーボード。仕様書 13.4） */
  methods: InputMethod[];
  /** キーボードで打った答え（手書きの問題は空） */
  typed: string[];
}

export type InputMethod = "ink" | "type";

/** 書き込みが確定する（トランザクションが終わる）まで待つ。直後に閉じても消えないように */
export async function saveVocabDraft(draft: VocabDraft): Promise<void> {
  const db = await getVocabDB();
  const tx = db.transaction("draft", "readwrite");
  await Promise.all([tx.store.put(draft, VOCAB_DRAFT_KEY), tx.done]);
}

export async function loadVocabDraft(): Promise<VocabDraft | null> {
  const db = await getVocabDB();
  return sanitizeVocabDraft(await db.get("draft", VOCAB_DRAFT_KEY));
}

export function sanitizeVocabDraft(value: unknown): VocabDraft | null {
  const d = sanitizeDraft(value);
  if (!d) return null;
  const r = (value as { range?: unknown }).range as
    { from?: unknown; to?: unknown } | undefined;
  const from = Number(r?.from);
  const to = Number(r?.to);
  const range =
    Number.isInteger(from) && Number.isInteger(to) && from >= 1 && from <= to
      ? { from, to }
      : { from: 1, to: 1 };
  const v = value as { methods?: unknown; typed?: unknown };
  const n = d.quiz.questionIds.length;
  const methods = Array.from({ length: n }, (_, i): InputMethod =>
    Array.isArray(v.methods) && v.methods[i] === "type" ? "type" : "ink",
  );
  const typed = Array.from({ length: n }, (_, i) => {
    const t = Array.isArray(v.typed) ? (v.typed as unknown[])[i] : "";
    return typeof t === "string" ? t : "";
  });
  return { ...d, range, methods, typed };
}

export async function deleteVocabDraft(): Promise<void> {
  const db = await getVocabDB();
  await db.delete("draft", VOCAB_DRAFT_KEY);
}
