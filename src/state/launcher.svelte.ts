import type { Mode, QuestionId, RangeSpec } from "../domain/types";
import type { VocabPaper } from "../domain/vocab/paper";
import type { VocabRange } from "../domain/vocab/records";
import type { SheetLayout } from "../domain/vocab/sheet";
import type { BaseDraft, HandwrittenQuiz } from "./handwritten-quiz.svelte";
import { kanjiQuiz } from "./kanji/quiz.svelte";
import { router } from "./router.svelte";
import { vocabQuiz } from "./vocab/quiz.svelte";

/** 途中の回を破棄してよいと決まったあとに行うこと */
type Action = () => void | Promise<void>;

interface Waiting {
  quiz: HandwrittenQuiz<BaseDraft>;
  /** ダイアログで回を呼ぶ名前（漢字: 回、英単語: テスト） */
  noun: string;
  action: Action;
}

/**
 * 新しい手書きの回を始める窓口（漢字・英単語で共通）。
 * 採点が終わっていない回があれば、破棄してよいかを先に聞く（仕様書 4.4、13.4）。
 * 確認のダイアログは App が `launcher.waiting` を見て出す。
 */
class Launcher {
  waiting = $state.raw<Waiting | null>(null);

  /** 漢字の回を始める */
  async launch(questionIds: QuestionId[], mode: Mode, range?: RangeSpec) {
    if (questionIds.length === 0) return;
    await this.beforeNewQuiz(async () => {
      await kanjiQuiz.start(questionIds, mode, range);
      router.go("answer");
    });
  }

  /** 英単語のテストを始める */
  async launchVocab(
    paper: VocabPaper,
    range: VocabRange,
    review: boolean,
    sheet: SheetLayout | null = null,
    pool: number[] | null = null,
  ) {
    if (paper.numbers.length === 0) return;
    await this.whenFree(vocabQuiz, "テスト", async () => {
      await vocabQuiz.start(paper, range, review, sheet, pool);
      router.go(vocabQuiz.route);
    });
  }

  /**
   * 新しい漢字の回につながる操作（「練習してから復習する」など）を、途中の回の確認をしてから行う。
   * 練習を終えたあとではなく、練習を始める前に聞くためのもの。
   */
  async beforeNewQuiz(action: Action) {
    await this.whenFree(kanjiQuiz, "回", action);
  }

  /** quiz に採点前の回がなければすぐに、あれば破棄してよいかを聞いてから action を行う */
  async whenFree<D extends BaseDraft>(
    quiz: HandwrittenQuiz<D>,
    noun: string,
    action: Action,
  ) {
    if (quiz.hasUnfinished) {
      this.waiting = {
        quiz: quiz as unknown as HandwrittenQuiz<BaseDraft>,
        noun,
        action,
      };
      return;
    }
    await action();
  }

  /** 途中の回を破棄して進める */
  async confirm() {
    const w = this.waiting;
    this.waiting = null;
    if (!w) return;
    await w.quiz.discard();
    await w.action();
  }

  cancel() {
    this.waiting = null;
  }
}

export const launcher = new Launcher();
