import { errorText } from "../domain/format";
import {
  allGraded,
  blankIndices,
  canConfirm,
  confirm,
  finish,
  giveUp,
  goTo,
  grade,
  isEach,
  isGaveUp,
  isRevealed,
  reveal,
  startQuiz,
  type ConfirmResult,
  type QuizState,
  type StartOptions,
} from "../domain/quiz-session";
import { nowIso } from "../domain/time";
import { compactOps, hasInk, type Op } from "../handwriting/strokes";
import type { Draft } from "../storage/draft";
import { newId } from "./ids";

const SAVE_DELAY_MS = 500;

/** 採点前の回の保存先（漢字・英単語で別の IndexedDB）。同時に1つまで */
export interface DraftStore<D> {
  load(): Promise<D | null>;
  save(draft: D): Promise<void>;
  remove(): Promise<void>;
}

/** 保存する回に、どちらにもある項目 */
export type BaseDraft = Draft;

/** 手書きの回の、画面の上での段階。none は回を開いていない */
export type QuizStep = "none" | "answering" | "grading" | "confirmed";

/**
 * 手書きの回の状態（漢字・英単語で共通。設計計画書 4.2 state）。
 * 解答 → 自己採点 → 確定 の流れ（domain/quiz-session.ts）に、手書きの自動保存、
 * 中断・再開・破棄を足したもの。漢字・英単語はこれを継いで、違う所だけを書く。
 */
export abstract class HandwrittenQuiz<D extends BaseDraft> {
  quiz = $state.raw<QuizState | null>(null);
  inks = $state.raw<Op[][]>([]);
  /** 起動時に見つかった、または中断した採点前の回（再開 / 破棄を聞く） */
  pending = $state.raw<D | null>(null);
  saveError = $state("");

  #timer: ReturnType<typeof setTimeout> | null = null;
  /** 確定した記録を書いている間か */
  #confirming = false;
  readonly #store: DraftStore<D>;

  constructor(store: DraftStore<D>) {
    this.#store = store;
    // タブを閉じる・隠すときに保存しておく
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") void this.saveNow();
      });
    }
  }

  /** 確定した記録を保存する（漢字・英単語で記録の形と保存先が違う） */
  protected abstract commit(r: ConfirmResult): Promise<void>;
  /** 回の状態に、各教科だけの項目を足して保存の形にする */
  protected abstract toDraft(base: BaseDraft): D;
  /** 保存した回から、各教科だけの項目を戻す */
  protected abstract restoreExtras(draft: D): void;
  /** 各教科だけの項目を空にする */
  protected abstract resetExtras(): void;
  /** i 問目を自動で判定できれば ○(true) / ×(false)、できなければ null（英単語のキーボードの答え） */
  protected abstract autoGradeAt(index: number): boolean | null;
  /** i 問目が、×の代わりに△と見せる答えか（数え方は×と同じ。英単語の先頭の大文字のミス） */
  abstract isTriangleAt(index: number): boolean;
  /** 確定のあとも回を残して結果画面で使うか（漢字は残す、英単語は結果を別に持つ） */
  protected readonly keepConfirmed: boolean = false;

  hasInkAt = (i: number) => hasInk(this.inks[i] ?? []);

  /** 今の回の段階（画面の切り替えに使う） */
  get step(): QuizStep {
    return this.quiz?.phase ?? "none";
  }

  /** 1問ずつ採点する回か */
  get each(): boolean {
    return this.quiz ? isEach(this.quiz) : false;
  }

  /** 1問ずつ採点する回で、i 問目の答え合わせをしたか */
  revealedAt = (i: number) => (this.quiz ? isRevealed(this.quiz, i) : false);

  /** i 問目に「分からない」を押したか */
  gaveUpAt = (i: number) => (this.quiz ? isGaveUp(this.quiz, i) : false);

  /** i 問目を「分からない」にする（×で決め、正しい答えを見せる） */
  giveUp(index: number) {
    if (!this.quiz) return;
    const next = giveUp(this.quiz, index);
    if (next === this.quiz) return;
    this.quiz = next;
    this.scheduleSave();
  }

  /** 全問に ○× が付いたか */
  get allGraded(): boolean {
    return this.quiz ? allGraded(this.quiz) : false;
  }

  async checkPending() {
    this.pending = await this.#store.load();
  }

  resumePending() {
    const p = this.pending;
    if (!p) return;
    this.quiz = p.quiz;
    this.inks = p.inks;
    this.restoreExtras(p);
    this.pending = null;
  }

  async discardPending() {
    this.pending = null;
    await this.#store.remove();
  }

  /** 新しい回を始める（前の回の保存は上書きする）。each は1問ずつ採点するか */
  protected begin(o: Omit<StartOptions, "sessionId" | "startedAt">) {
    this.cancelTimer();
    this.pending = null;
    this.quiz = startQuizState(o);
    this.inks = o.questionIds.map(() => []);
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

  /** 何も答えていない問題の位置 */
  blanks(): number[] {
    return blankIndices(
      this.inks.map((_, i) => this.isAnswered(i) || this.gaveUpAt(i)),
    );
  }

  /** i 問目に答えたか（英単語はキーボードの答えも見る） */
  protected isAnswered(i: number): boolean {
    return this.hasInkAt(i);
  }

  /** 1問ずつ採点する回で、i 問目の答え合わせをする */
  reveal(index: number) {
    if (!this.quiz) return;
    const next = reveal(this.quiz, index);
    if (next === this.quiz) return;
    // キーボードの答えなど、自動で判定できるものは ○× を付けておく（付け直せる）
    const g = this.autoGradeAt(index);
    this.quiz = g === null ? next : grade(next, index, g);
    this.scheduleSave();
  }

  /** 1問ずつ採点する回を、全問に ○× が付いたあとで確定する（採点画面は通らない） */
  async confirmEach(): Promise<boolean> {
    if (!this.quiz || !this.each || !allGraded(this.quiz)) return false;
    this.quiz = finish(this.quiz);
    return this.confirm();
  }

  /** 解答を終えて採点に進む */
  async finish() {
    if (!this.quiz) return;
    this.quiz = this.afterFinish(finish(this.quiz));
    await this.saveNow();
  }

  /** 採点に進んだ直後の状態を直す（英単語: キーボードの問題に自動で○×） */
  protected afterFinish(q: QuizState): QuizState {
    return q;
  }

  grade(index: number, correct: boolean) {
    if (!this.quiz) return;
    this.quiz = grade(this.quiz, index, correct);
    this.scheduleSave();
  }

  get canConfirm() {
    return this.quiz ? canConfirm(this.quiz) : false;
  }

  /** 採点が終わっていない回（中断中を含む）があるか */
  get hasUnfinished(): boolean {
    return (
      (this.quiz !== null && this.quiz.phase !== "confirmed") ||
      this.pending !== null
    );
  }

  /** 採点を確定する。記録を足し、手書きを消す */
  async confirm(): Promise<boolean> {
    if (!this.quiz) return false;
    const r = confirm(this.quiz, nowIso(), newId);
    if (!r) return false;
    this.cancelTimer();
    this.#confirming = true;
    try {
      await this.commit(r);
    } finally {
      this.#confirming = false;
    }
    this.quiz = this.keepConfirmed ? r.state : null;
    this.inks = [];
    this.resetExtras();
    return true;
  }

  /** 中断して、あとで再開できるようにする */
  async suspend() {
    const id = this.quiz?.sessionId;
    // 記録を書いている間に保存すると、確定した回がまた「途中の回」になる
    if (!id || this.#confirming || this.quiz?.phase === "confirmed") return;
    await this.saveNow();
    // 保存を待つ間に、破棄や確定で回が変わっていたら何もしない
    if (this.quiz?.sessionId !== id) return;
    this.pending = this.snapshot();
    this.close();
  }

  /** 画面に出している回を閉じる（保存は消さない。結果画面から戻るときやクリアの後） */
  close() {
    this.cancelTimer();
    this.quiz = null;
    this.inks = [];
    this.resetExtras();
  }

  /** 回を破棄する（統計に記録しない）。中断中の回も消える */
  async discard() {
    this.close();
    this.pending = null;
    await this.#store.remove();
  }

  protected scheduleSave() {
    this.cancelTimer();
    this.#timer = setTimeout(() => void this.saveNow(), SAVE_DELAY_MS);
  }

  private cancelTimer() {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
  }

  private snapshot(): D {
    return this.toDraft({
      quiz: this.quiz!,
      inks: this.inks,
      savedAt: nowIso(),
    });
  }

  async saveNow() {
    this.cancelTimer();
    if (!this.quiz || this.quiz.phase === "confirmed") return;
    try {
      const d = this.snapshot();
      await this.#store.save({
        ...d,
        inks: d.inks.map((ops) => compactOps(ops)),
      });
      this.saveError = "";
    } catch (e) {
      this.saveError = errorText(e);
    }
  }
}

function startQuizState(o: Omit<StartOptions, "sessionId" | "startedAt">) {
  return startQuiz({
    ...o,
    sessionId: newId(),
    startedAt: nowIso(),
  });
}
