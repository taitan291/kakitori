import type { MergePlan } from "../../domain/backup";
import { DEFAULT_CONFIG } from "../../domain/config";
import { computeReview, latestResults } from "../../domain/review";
import type { VocabAttempt, VocabSession } from "../../domain/vocab/records";
import {
  addVocabAttempt,
  addVocabRecords,
  clearVocabHistory,
  commitVocabSession,
  loadVocabHistory,
  putVocabSession,
} from "../../storage/vocab/repo";

export type VocabMergePlan = MergePlan<VocabSession, VocabAttempt>;

/** 英単語の解答記録と、復習の派生値 */
class VocabHistoryState {
  loaded = $state(false);
  attempts = $state.raw<VocabAttempt[]>([]);
  sessions = $state.raw<VocabSession[]>([]);
  /** 復習リスト（別々の回で3回続けて正解したら外れる。漢字と同じ） */
  review = $derived(
    computeReview(this.attempts, DEFAULT_CONFIG.graduateStreak),
  );
  latest = $derived(latestResults(this.attempts));

  #loading: Promise<void> | null = null;

  load(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    this.#loading ??= loadVocabHistory()
      .then((h) => {
        this.attempts = h.attempts;
        this.sessions = h.sessions;
        this.loaded = true;
      })
      .finally(() => (this.#loading = null));
    return this.#loading;
  }

  /** 1問ずつ記録する（手書き以外のモード） */
  async record(session: VocabSession, attempt: VocabAttempt) {
    this.attempts = [...this.attempts, attempt];
    this.sessions = [
      ...this.sessions.filter((s) => s.id !== session.id),
      session,
    ];
    await addVocabAttempt(session, attempt);
  }

  async saveSession(session: VocabSession) {
    this.sessions = [
      ...this.sessions.filter((s) => s.id !== session.id),
      session,
    ];
    await putVocabSession(session);
  }

  /** 手書きの採点を確定する */
  async commit(session: VocabSession, attempts: VocabAttempt[]) {
    await commitVocabSession(session, attempts);
    this.attempts = [...this.attempts, ...attempts];
    this.sessions = [...this.sessions, session];
  }

  async merge(plan: VocabMergePlan) {
    await this.load();
    await addVocabRecords(plan.newSessions, plan.newAttempts);
    this.attempts = [...this.attempts, ...plan.newAttempts];
    this.sessions = [...this.sessions, ...plan.newSessions];
  }

  async clear() {
    await this.load();
    await clearVocabHistory();
    this.attempts = [];
    this.sessions = [];
  }
}

export const vocabHistory = new VocabHistoryState();
