import { sanitizeDraft, type Draft } from "../draft";
import { getDB } from "./db";

export type { Draft };

export const DRAFT_KEY = "current";

export async function saveDraft(draft: Draft): Promise<void> {
  const db = await getDB();
  await db.put("draft", draft, DRAFT_KEY);
}

export async function loadDraft(): Promise<Draft | null> {
  const db = await getDB();
  return sanitizeDraft(await db.get("draft", DRAFT_KEY));
}

export async function deleteDraft(): Promise<void> {
  const db = await getDB();
  await db.delete("draft", DRAFT_KEY);
}
