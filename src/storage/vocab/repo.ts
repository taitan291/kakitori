import type { VocabAttempt, VocabSession } from "../../domain/vocab/records";
import { getVocabDB } from "./db";
import { VOCAB_DRAFT_KEY } from "./drafts-repo";

export interface VocabHistory {
  attempts: VocabAttempt[];
  sessions: VocabSession[];
}

export async function loadVocabHistory(): Promise<VocabHistory> {
  const db = await getVocabDB();
  const [attempts, sessions] = await Promise.all([
    db.getAll("attempts"),
    db.getAll("sessions"),
  ]);
  return { attempts, sessions };
}

/** 1問ずつ記録するモード（手書き以外）。回の記録も一緒に上書きする */
export async function addVocabAttempt(
  session: VocabSession,
  attempt: VocabAttempt,
): Promise<void> {
  const db = await getVocabDB();
  const tx = db.transaction(["attempts", "sessions"], "readwrite");
  await Promise.all([
    tx.objectStore("sessions").put(session),
    tx.objectStore("attempts").put(attempt),
    tx.done,
  ]);
}

/** 回の記録だけを保存する（始めたとき・終わったとき） */
export async function putVocabSession(session: VocabSession): Promise<void> {
  const db = await getVocabDB();
  await db.put("sessions", session);
}

/** 手書きの採点の確定。記録を足し、手書きのデータを消す（1つのトランザクション） */
export async function commitVocabSession(
  session: VocabSession,
  attempts: readonly VocabAttempt[],
): Promise<void> {
  const db = await getVocabDB();
  const tx = db.transaction(["attempts", "sessions", "draft"], "readwrite");
  await Promise.all([
    tx.objectStore("sessions").put(session),
    ...attempts.map((a) => tx.objectStore("attempts").put(a)),
    tx.objectStore("draft").delete(VOCAB_DRAFT_KEY),
    tx.done,
  ]);
}

/** JSONの統合用の一括追加（重複は呼ぶ側で除いておく） */
export async function addVocabRecords(
  sessions: readonly VocabSession[],
  attempts: readonly VocabAttempt[],
): Promise<void> {
  const db = await getVocabDB();
  const tx = db.transaction(["attempts", "sessions"], "readwrite");
  await Promise.all([
    ...sessions.map((s) => tx.objectStore("sessions").put(s)),
    ...attempts.map((a) => tx.objectStore("attempts").put(a)),
    tx.done,
  ]);
}

/** 英単語の統計データをクリア。解答記録・回の記録・途中の書き取りを消す */
export async function clearVocabHistory(): Promise<void> {
  const db = await getVocabDB();
  const tx = db.transaction(["attempts", "sessions", "draft"], "readwrite");
  await Promise.all([
    tx.objectStore("attempts").clear(),
    tx.objectStore("sessions").clear(),
    tx.objectStore("draft").clear(),
    tx.done,
  ]);
}
