import { shuffle } from "../../domain/random";
import { toLocalIso } from "../../domain/time";
import { choiceDirection, type VocabMode } from "../../domain/vocab/modes";
import type { VocabRange, VocabSession } from "../../domain/vocab/records";
import {
  blankInfo,
  isTypedCorrect,
  makeChoices,
  normalizeAnswer,
  normalizeTyped,
  type Word,
} from "../../domain/vocab/words";
import { vocabHistory } from "./history.svelte";
import { newId } from "../ids";
import { vocabResult } from "./result.svelte";
import { vocabWords } from "./words.svelte";

/**
 * 手書き以外のモードの、今の回（岩英語と同じ流れ）。1問答えるたびに記録する。
 * 画面を閉じると回は消える（答えた分の記録は残る）。
 */
class VocabStudyState {
  session = $state.raw<VocabSession | null>(null);
  queue = $state.raw<Word[]>([]);
  index = $state(0);
  answered = $state(false);
  flipped = $state(false);
  /** 4択で選んだ位置 */
  picked = $state<number | null>(null);
  choices = $state.raw<Word[]>([]);
  typed = $state("");
  typedOk = $state<boolean | null>(null);
  wrong = $state.raw<number[]>([]);
  saveError = $state("");

  current = $derived(this.queue[this.index]);
  get mode(): VocabMode | null {
    return this.session?.mode ?? null;
  }
  get isLast() {
    return this.index + 1 >= this.queue.length;
  }

  start(mode: VocabMode, words: Word[], range: VocabRange, review: boolean) {
    if (words.length === 0) return;
    const queue = shuffle(words, Math.random);
    this.session = {
      id: newId(),
      startedAt: toLocalIso(new Date()),
      mode,
      count: queue.length,
      range,
      review,
    };
    this.queue = queue;
    this.index = 0;
    this.wrong = [];
    this.saveError = "";
    this.prepare();
  }

  private prepare() {
    this.answered = false;
    this.flipped = false;
    this.picked = null;
    this.typed = "";
    this.typedOk = null;
    const w = this.current;
    const dir = this.session ? choiceDirection(this.session.mode) : null;
    this.choices =
      w && dir && this.session
        ? makeChoices(
            w,
            dir,
            vocabWords.inRange(this.session.range.from, this.session.range.to),
            vocabWords.list,
            Math.random,
          )
        : [];
  }

  flip() {
    this.flipped = !this.flipped;
  }

  /** 答えを記録する */
  private async record(correct: boolean) {
    const w = this.current;
    const s = this.session;
    if (!w || !s || this.answered) return;
    this.answered = true;
    if (!correct) this.wrong = [...this.wrong, w.n];
    try {
      await vocabHistory.record(s, {
        id: newId(),
        questionId: String(w.n),
        sessionId: s.id,
        mode: s.mode,
        correct,
        answeredAt: toLocalIso(new Date()),
      });
    } catch (e) {
      this.saveError = e instanceof Error ? e.message : String(e);
    }
  }

  /** フラッシュカードの「覚えた / まだ」。答えてすぐ次へ */
  async answerFlash(known: boolean) {
    if (!this.flipped || this.answered) return;
    await this.record(known);
    this.next();
  }

  /** フラッシュカードの「分からない」。裏を見せて「まだ」と記録し、「次へ」を待つ */
  async flashDontKnow() {
    if (this.answered) return;
    this.flipped = true;
    await this.record(false);
  }

  async pick(k: number) {
    if (this.answered || k < 0 || k >= this.choices.length) return;
    const w = this.current;
    if (!w) return;
    this.picked = k;
    await this.record(this.choices[k]?.n === w.n);
  }

  /** 正しい答え（タイピングは原形、穴埋めは例文の中の形） */
  expected(): string {
    const w = this.current;
    if (!w) return "";
    if (this.mode === "fill") return blankInfo(w)?.answer ?? w.en;
    return w.en;
  }

  async check() {
    if (this.answered) return;
    const v = normalizeAnswer(this.typed);
    if (!v) return;
    const w = this.current;
    if (!w) return;
    const ok =
      this.mode === "fill"
        ? normalizeTyped(this.typed) === normalizeTyped(this.expected())
        : isTypedCorrect(w, this.typed, vocabWords.spellings);
    this.typedOk = ok;
    await this.record(ok);
  }

  /** 「分からない」（タイピング・穴埋め・4択）。不正解として記録し、正しい答えを見せる */
  async giveUp() {
    if (this.answered) return;
    this.typedOk = false;
    await this.record(false);
  }

  /** 次の問題へ。最後なら回を終えて true を返す */
  next(): boolean {
    if (!this.answered) return false;
    if (this.isLast) {
      this.finish();
      return true;
    }
    this.index++;
    this.prepare();
    return false;
  }

  private finish() {
    const s = this.session;
    if (!s) return;
    const done = { ...s, finishedAt: toLocalIso(new Date()) };
    void vocabHistory.saveSession(done).catch(() => {});
    vocabResult.set({
      mode: s.mode,
      range: s.range,
      review: s.review,
      numbers: this.queue.map((w) => w.n),
      wrong: [...this.wrong],
    });
    this.session = null;
  }

  /** 途中でやめる（答えた分の記録は残る） */
  quit() {
    this.session = null;
    this.queue = [];
  }
}

export const vocabStudy = new VocabStudyState();
