import {
  blankIndices,
  canConfirm,
  confirm,
  finish,
  goTo,
  grade,
  startQuiz,
  wrongQuestionIds,
  type QuizState,
} from "../../domain/quiz-session";
import { toLocalIso } from "../../domain/time";
import type { VocabRange } from "../../domain/vocab/records";
import { compactOps, hasInk, type Op } from "../../handwriting/strokes";
import {
  deleteVocabDraft,
  loadVocabDraft,
  saveVocabDraft,
  type VocabDraft,
} from "../../storage/vocab/draft";
import { vocabHistory } from "./history.svelte";
import { newId } from "./ids";
import { vocabResult } from "./result.svelte";

const SAVE_DELAY_MS = 500;

/**
 * 英単語の手書きの書き取り（仕様書 13.4）。漢字の出題（active-quiz）と同じ流れで、
 * 解答 → 自己採点 → 確定。手書きは確定まで IndexedDB に保存しておく。
 */
class VocabWriteState {
  quiz = $state.raw<QuizState | null>(null);
  range = $state.raw<VocabRange>({ from: 1, to: 1 });
  inks = $state.raw<Op[][]>([]);
  pending = $state.raw<VocabDraft | null>(null);
  saveError = $state("");
  #timer: ReturnType<typeof setTimeout> | null = null;

  async checkPending() {
    this.pending = await loadVocabDraft();
  }

  resumePending() {
    if (!this.pending) return;
    this.quiz = this.pending.quiz;
    this.inks = this.pending.inks;
    this.range = this.pending.range;
    this.pending = null;
  }

  async discardPending() {
    this.pending = null;
    await deleteVocabDraft();
  }

  async start(numbers: number[], range: VocabRange, review: boolean) {
    this.cancelTimer();
    this.pending = null;
    this.range = range;
    this.quiz = startQuiz({
      sessionId: newId(),
      mode: review ? "review" : "normal",
      startedAt: toLocalIso(new Date()),
      questionIds: numbers.map(String),
    });
    this.inks = numbers.map(() => []);
    await this.saveNow();
  }

  setInk(index: number, ops: Op[]) {
    const inks = [...this.inks];
    inks[index] = ops;
    this.inks = inks;
    this.scheduleSave();
  }

  goTo(index: number) {
    if (!this.quiz) return;
    this.quiz = goTo(this.quiz, index);
    this.scheduleSave();
  }

  blanks(): number[] {
    return blankIndices(this.inks.map((ops) => hasInk(ops)));
  }

  async finish() {
    if (!this.quiz) return;
    this.quiz = finish(this.quiz);
    await this.saveNow();
  }

  grade(index: number, correct: boolean) {
    if (!this.quiz) return;
    this.quiz = grade(this.quiz, index, correct);
    this.scheduleSave();
  }

  get canConfirm() {
    return this.quiz ? canConfirm(this.quiz) : false;
  }

  get hasUnfinished(): boolean {
    return (
      (this.quiz !== null && this.quiz.phase !== "confirmed") ||
      this.pending !== null
    );
  }

  /** 採点を確定する。記録を足し、手書きを消す */
  async confirm(): Promise<boolean> {
    if (!this.quiz) return false;
    const r = confirm(this.quiz, toLocalIso(new Date()), newId);
    if (!r) return false;
    this.cancelTimer();
    const review = this.quiz.mode === "review";
    await vocabHistory.commit(
      {
        id: r.session.id,
        startedAt: r.session.startedAt,
        ...(r.session.finishedAt ? { finishedAt: r.session.finishedAt } : {}),
        mode: "write",
        count: r.session.count,
        range: this.range,
        review,
      },
      r.attempts.map((a) => ({ ...a, mode: "write" as const })),
    );
    vocabResult.set({
      mode: "write",
      range: this.range,
      review,
      numbers: this.quiz.questionIds.map(Number),
      wrong: wrongQuestionIds(r.state).map(Number),
    });
    this.quiz = null;
    this.inks = [];
    return true;
  }

  /** 中断して、あとで再開できるようにする */
  async suspend() {
    if (!this.quiz) return;
    await this.saveNow();
    this.pending = {
      quiz: this.quiz,
      inks: this.inks,
      range: this.range,
      savedAt: toLocalIso(new Date()),
    };
    this.quiz = null;
    this.inks = [];
  }

  /** 回を破棄する（記録しない） */
  async discard() {
    this.cancelTimer();
    this.quiz = null;
    this.inks = [];
    this.pending = null;
    await deleteVocabDraft();
  }

  /** 今の回の状態に合う画面 */
  get route(): "en" | "en/write" | "en/grade" {
    const phase = this.quiz?.phase;
    if (phase === "answering") return "en/write";
    if (phase === "grading") return "en/grade";
    return "en";
  }

  private cancelTimer() {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
  }

  private scheduleSave() {
    this.cancelTimer();
    this.#timer = setTimeout(() => void this.saveNow(), SAVE_DELAY_MS);
  }

  async saveNow() {
    this.cancelTimer();
    if (!this.quiz || this.quiz.phase === "confirmed") return;
    try {
      await saveVocabDraft({
        quiz: this.quiz,
        inks: this.inks.map((ops) => compactOps(ops)),
        range: this.range,
        savedAt: toLocalIso(new Date()),
      });
      this.saveError = "";
    } catch (e) {
      this.saveError = e instanceof Error ? e.message : String(e);
    }
  }
}

export const vocabWrite = new VocabWriteState();

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void vocabWrite.saveNow();
  });
}
