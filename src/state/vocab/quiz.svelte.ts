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
import { isTypedCorrect } from "../../domain/vocab/words";
import { compactOps, hasInk, type Op } from "../../handwriting/strokes";
import {
  deleteVocabDraft,
  loadVocabDraft,
  saveVocabDraft,
  type InputMethod,
  type VocabDraft,
} from "../../storage/vocab/drafts-repo";
import { vocabHistory } from "./history.svelte";
import { newId } from "./ids";
import { vocabResult } from "./result.svelte";
import { vocabSettings } from "./settings.svelte";
import { vocabWords } from "./words.svelte";

const SAVE_DELAY_MS = 500;

/**
 * 英単語の書き取り（仕様書 13.4）。漢字の出題（active-quiz）と同じ流れで、
 * 解答 → 自己採点 → 確定。手書きは確定まで IndexedDB に保存しておく。
 * 1問ずつ「手書き」か「キーボード」で答えられ、キーボードの問題は採点に進むときに自動で○×を付ける。
 */
class VocabWriteState {
  quiz = $state.raw<QuizState | null>(null);
  range = $state.raw<VocabRange>({ from: 1, to: 1 });
  inks = $state.raw<Op[][]>([]);
  methods = $state.raw<InputMethod[]>([]);
  typed = $state.raw<string[]>([]);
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
    this.methods = this.pending.methods;
    this.typed = this.pending.typed;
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
    const method = vocabSettings.value.writeInput;
    this.methods = numbers.map(() => method);
    this.typed = numbers.map(() => "");
    await this.saveNow();
  }

  /** i 問目の答え方を変える。次の問題からもこの答え方で始める */
  setMethod(index: number, method: InputMethod) {
    const methods = [...this.methods];
    for (let i = index; i < methods.length; i++) {
      // まだ何も答えていない後の問題も同じ答え方にそろえる
      if (i === index || (!hasInk(this.inks[i] ?? []) && !this.typed[i]))
        methods[i] = method;
    }
    this.methods = methods;
    if (vocabSettings.value.writeInput !== method)
      vocabSettings.update({ writeInput: method });
    this.scheduleSave();
  }

  setTyped(index: number, text: string) {
    const typed = [...this.typed];
    typed[index] = text;
    this.typed = typed;
    this.scheduleSave();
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
    return blankIndices(
      this.inks.map((ops, i) =>
        this.methods[i] === "type"
          ? (this.typed[i] ?? "").trim() !== ""
          : hasInk(ops),
      ),
    );
  }

  /** 採点に進む。キーボードで答えた問題は自動で○×を付ける（採点画面で付け直せる） */
  async finish() {
    if (!this.quiz) return;
    let q = finish(this.quiz);
    q.questionIds.forEach((id, i) => {
      if (this.methods[i] !== "type") return;
      const w = vocabWords.get(id);
      q = grade(
        q,
        i,
        !!w && isTypedCorrect(w, this.typed[i] ?? "", vocabWords.spellings),
      );
    });
    // 最初の手書きの問題から採点する（全部キーボードなら1問目）
    const firstInk = this.methods.findIndex((m) => m !== "type");
    this.quiz = goTo(q, Math.max(0, firstInk));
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
      // キーボードで答えた問題は「タイピング」の解答として記録する
      r.attempts.map((a, i) => ({
        ...a,
        mode:
          this.methods[i] === "type" ? ("type" as const) : ("write" as const),
      })),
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
    this.methods = [];
    this.typed = [];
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
      methods: this.methods,
      typed: this.typed,
      savedAt: toLocalIso(new Date()),
    };
    this.quiz = null;
    this.inks = [];
    this.methods = [];
    this.typed = [];
  }

  /** 回を破棄する（記録しない） */
  async discard() {
    this.cancelTimer();
    this.quiz = null;
    this.inks = [];
    this.methods = [];
    this.typed = [];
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
        methods: this.methods,
        typed: this.typed,
        savedAt: toLocalIso(new Date()),
      });
      this.saveError = "";
    } catch (e) {
      this.saveError = e instanceof Error ? e.message : String(e);
    }
  }
}

export const vocabQuiz = new VocabWriteState();

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void vocabQuiz.saveNow();
  });
}
