import {
  goTo,
  grade,
  wrongQuestionIds,
  type ConfirmResult,
  type QuizState,
} from "../../domain/quiz-session";
import type { VocabRange } from "../../domain/vocab/records";
import { isTypedCorrect } from "../../domain/vocab/words";
import {
  deleteVocabDraft,
  loadVocabDraft,
  saveVocabDraft,
  type InputMethod,
  type VocabDraft,
} from "../../storage/vocab/drafts-repo";
import { HandwrittenQuiz, type BaseDraft } from "../handwritten-quiz.svelte";
import { vocabHistory } from "./history.svelte";
import { vocabResult } from "./result.svelte";
import { vocabSettings } from "./settings.svelte";
import { vocabWords } from "./words.svelte";

/**
 * 英単語の手書きの書き取り（仕様書 13.4）。流れと保存は漢字と同じ HandwrittenQuiz。
 * 違う所: 1問ずつ「手書き」か「キーボード」で答えられ、キーボードの問題は採点に進むときに自動で○×を付ける。
 * 確定したら、記録を英単語の形に直して保存し、結果は vocabResult に渡す。
 */
class VocabQuiz extends HandwrittenQuiz<VocabDraft> {
  range = $state.raw<VocabRange>({ from: 1, to: 1 });
  methods = $state.raw<InputMethod[]>([]);
  typed = $state.raw<string[]>([]);

  constructor() {
    super({
      load: loadVocabDraft,
      save: saveVocabDraft,
      remove: deleteVocabDraft,
    });
  }

  /** quiz の mode は「normal（範囲から）/ review（復習リストから）」の意味で使う */
  async start(numbers: number[], range: VocabRange, review: boolean) {
    this.begin({
      questionIds: numbers.map(String),
      mode: review ? "review" : "normal",
    });
    this.range = range;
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
      if (i === index || (!this.hasInkAt(i) && !this.typed[i]))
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

  /** 今の回の状態に合う画面 */
  get route(): "en" | "en/write" | "en/grade" {
    const step = this.step;
    if (step === "answering") return "en/write";
    if (step === "grading") return "en/grade";
    return "en";
  }

  protected override isAnswered(i: number): boolean {
    return this.methods[i] === "type"
      ? (this.typed[i] ?? "").trim() !== ""
      : this.hasInkAt(i);
  }

  /** キーボードで答えた問題は自動で○×を付ける（採点画面で付け直せる） */
  protected override afterFinish(q: QuizState): QuizState {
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
    return goTo(q, Math.max(0, firstInk));
  }

  protected async commit(r: ConfirmResult) {
    const review = r.state.mode === "review";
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
      numbers: r.state.questionIds.map(Number),
      wrong: wrongQuestionIds(r.state).map(Number),
    });
  }

  protected toDraft(base: BaseDraft): VocabDraft {
    return {
      ...base,
      range: this.range,
      methods: this.methods,
      typed: this.typed,
    };
  }

  protected restoreExtras(d: VocabDraft) {
    this.range = d.range;
    this.methods = d.methods;
    this.typed = d.typed;
  }

  protected resetExtras() {
    this.methods = [];
    this.typed = [];
  }
}

export const vocabQuiz = new VocabQuiz();
