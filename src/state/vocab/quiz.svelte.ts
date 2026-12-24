import {
  goTo,
  grade,
  wrongQuestionIds,
  type ConfirmResult,
  type QuizState,
} from "../../domain/quiz-session";
import type { TestKind, TestMode } from "../../domain/vocab/modes";
import {
  autoGrade,
  isCapitalSlip,
  type VocabPaper,
} from "../../domain/vocab/paper";
import type { VocabRange } from "../../domain/vocab/records";
import type { SheetLayout } from "../../domain/vocab/sheet";
import type { Word } from "../../domain/vocab/words";
import { hasInkInRect } from "../../handwriting/crop";
import { compactOps, type Op } from "../../handwriting/strokes";
import { vocabDB } from "../../storage/vocab/db";
import type { InputMethod, VocabDraft } from "../../storage/vocab/draft";
import { HandwrittenQuiz, type BaseDraft } from "../handwritten-quiz.svelte";
import { settings } from "../settings.svelte";
import { vocabHistory } from "./history.svelte";
import { vocabResult } from "./result.svelte";
import { vocabSettings } from "./settings.svelte";
import { vocabWords } from "./words.svelte";

/**
 * 英単語のテスト（仕様書 13.4）。流れと保存は漢字と同じ HandwrittenQuiz。
 * 違う所: 問題ごとに形（A 語群から選ぶ・B 和訳つきの穴埋め・C 太字の意味）があり、
 * 1問ずつ「手書き」か「キーボード」で答えられ、キーボードの問題は採点に進むときに自動で○×を付ける。
 * 確定したら、記録を英単語の形に直して保存し、結果は vocabResult に渡す。
 */
class VocabQuiz extends HandwrittenQuiz<VocabDraft> {
  range = $state.raw<VocabRange>({ from: 1, to: 1 });
  /** 選んだ単語の番号。null は range のすべて（VocabResult と同じ） */
  pool = $state.raw<number[] | null>(null);
  methods = $state.raw<InputMethod[]>([]);
  typed = $state.raw<string[]>([]);
  paperMode = $state<TestMode>("exam");
  kinds = $state.raw<TestKind[]>([]);
  choices = $state.raw<number[][]>([]);
  /** 紙の小テストの紙面（小テスト形式。仕様書 13.4.1）。null は1問ずつの画面 */
  sheet = $state.raw<SheetLayout | null>(null);
  /** 紙面全体の手書き（座標は紙の幅を 1 とする割合） */
  pageInk = $state.raw<Op[]>([]);

  constructor() {
    super(vocabDB.drafts);
  }

  /** quiz の mode は「normal（範囲から）/ review（復習リストから）」の意味で使う */
  async start(
    paper: VocabPaper,
    range: VocabRange,
    review: boolean,
    sheet: SheetLayout | null = null,
    pool: number[] | null = null,
  ) {
    const numbers = paper.numbers;
    this.begin({
      questionIds: numbers.map(String),
      mode: review ? "review" : "normal",
      // 紙面に書く小テストは最後にまとめて採点する
      each: !sheet && settings.value.gradeEach,
    });
    this.range = range;
    this.pool = pool;
    this.paperMode = paper.mode;
    this.kinds = [...paper.kinds];
    this.choices = paper.choices.map((c) => [...c]);
    this.sheet = sheet;
    this.pageInk = [];
    // 紙面に書くときは手書きだけ
    const method = sheet ? "ink" : vocabSettings.value.writeInput;
    this.methods = numbers.map(() => method);
    this.typed = numbers.map(() => "");
    await this.saveNow();
  }

  setPageInk(ops: Op[]) {
    this.pageInk = ops;
    this.scheduleSave();
  }

  /** 紙面をやめて1問ずつの画面で解く（紙面にまだ何も書いていないときだけ） */
  useCards() {
    if (!this.sheet || this.pageInk.length > 0) return;
    this.sheet = null;
    this.scheduleSave();
  }

  kindAt(i: number): TestKind {
    return this.kinds[i] ?? "tfill";
  }

  /** i 問目の A の語群の単語（B・C は空） */
  choiceWordsAt(i: number): Word[] {
    return (this.choices[i] ?? [])
      .map((n) => vocabWords.get(n))
      .filter((w) => w !== undefined);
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
  get route(): "en" | "en/write" | "en/sheet" | "en/grade" {
    const step = this.step;
    if (step === "answering") return this.sheet ? "en/sheet" : "en/write";
    if (step === "grading") return "en/grade";
    return "en";
  }

  protected override isAnswered(i: number): boolean {
    const rect = this.sheet?.answers[i];
    if (rect) return hasInkInRect(this.pageInk, rect);
    return this.methods[i] === "type"
      ? (this.typed[i] ?? "").trim() !== ""
      : this.hasInkAt(i);
  }

  /**
   * キーボードで答えた問題は自動で○×を付ける（採点画面で付け直せる）。
   * C（意味）で訳と一致しなかったものは付けずに残す
   */
  protected override afterFinish(q: QuizState): QuizState {
    q.questionIds.forEach((_, i) => {
      // 1問ずつ採点した回などで、もう ○× が付いている問題はそのまま
      if (q.grades[i] !== null) return;
      const g = this.autoGradeAt(i);
      if (g !== null) q = grade(q, i, g);
    });
    // まだ○×のない最初の問題から採点する（全部付いていれば1問目）
    return goTo(
      q,
      Math.max(
        0,
        q.grades.findIndex((g) => g === null),
      ),
    );
  }

  /** キーボードで答えた問題の自動の ○×（判定できなければ null。手書きは null） */
  protected autoGradeAt(i: number): boolean | null {
    if (this.methods[i] !== "type") return null;
    const w = vocabWords.get(this.quiz?.questionIds[i] ?? "");
    return w ? autoGrade(w, this.kindAt(i), this.typed[i] ?? "") : false;
  }

  /** キーボードの答えが、先頭の大文字を小文字で打っただけか */
  isTriangleAt(i: number): boolean {
    if (this.methods[i] !== "type" || this.gaveUpAt(i)) return false;
    const w = vocabWords.get(this.quiz?.questionIds[i] ?? "");
    return w ? isCapitalSlip(w, this.kindAt(i), this.typed[i] ?? "") : false;
  }

  protected async commit(r: ConfirmResult) {
    const review = r.state.mode === "review";
    await vocabHistory.commit(
      {
        id: r.session.id,
        startedAt: r.session.startedAt,
        ...(r.session.finishedAt ? { finishedAt: r.session.finishedAt } : {}),
        mode: this.paperMode,
        count: r.session.count,
        range: this.range,
        review,
      },
      // 解答の記録のモードは問題の形（A・B・C）。手書きかキーボードかは分けない
      r.attempts.map((a, i) => ({ ...a, mode: this.kindAt(i) })),
    );
    vocabResult.set({
      mode: this.paperMode,
      range: this.range,
      pool: this.pool,
      review,
      numbers: r.state.questionIds.map(Number),
      wrong: wrongQuestionIds(r.state).map(Number),
    });
  }

  protected toDraft(base: BaseDraft): VocabDraft {
    return {
      ...base,
      range: this.range,
      pool: this.pool,
      methods: this.methods,
      typed: this.typed,
      paperMode: this.paperMode,
      kinds: this.kinds,
      choices: this.choices,
      sheet: this.sheet,
      pageInk: compactOps(this.pageInk),
    };
  }

  protected restoreExtras(d: VocabDraft) {
    this.range = d.range;
    this.pool = d.pool;
    this.methods = d.methods;
    this.typed = d.typed;
    this.paperMode = d.paperMode;
    this.kinds = d.kinds;
    this.choices = d.choices;
    this.sheet = d.sheet;
    this.pageInk = d.pageInk;
  }

  protected resetExtras() {
    this.pool = null;
    this.methods = [];
    this.typed = [];
    this.kinds = [];
    this.choices = [];
    this.sheet = null;
    this.pageInk = [];
  }
}

export const vocabQuiz = new VocabQuiz();
