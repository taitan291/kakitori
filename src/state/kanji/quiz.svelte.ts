import type { ConfirmResult } from "../../domain/quiz-session";
import type { Mode, QuestionId, RangeSpec } from "../../domain/types";
import {
  deleteDraft,
  loadDraft,
  saveDraft,
  type Draft,
} from "../../storage/kanji/drafts-repo";
import { HandwrittenQuiz, type BaseDraft } from "../handwritten-quiz.svelte";
import { settings } from "../settings.svelte";
import { history } from "./history.svelte";

/**
 * 漢字の手書きの回（設計計画書 4.2 state）。流れと保存は HandwrittenQuiz と同じで、
 * 確定したあとも回を残して結果画面に出す。
 */
class KanjiQuiz extends HandwrittenQuiz<Draft> {
  protected override readonly keepConfirmed = true;

  constructor() {
    super({ load: loadDraft, save: saveDraft, remove: deleteDraft });
  }

  async start(questionIds: QuestionId[], mode: Mode, range?: RangeSpec) {
    this.begin({
      questionIds,
      mode,
      ...(range ? { range } : {}),
      each: settings.value.gradeEach,
    });
    await this.saveNow();
  }

  /** 今の回の状態に合う画面 */
  get route(): "home" | "answer" | "grading" | "result" {
    const step = this.step;
    if (step === "answering") return "answer";
    if (step === "grading") return "grading";
    if (step === "confirmed") return "result";
    return "home";
  }

  protected async commit(r: ConfirmResult) {
    await history.commit(r.session, r.attempts);
  }
  protected toDraft(base: BaseDraft): Draft {
    return base;
  }
  protected restoreExtras() {}
  protected resetExtras() {}
  protected autoGradeAt() {
    return null;
  }

  /** 漢字に△はない */
  isTriangleAt(): boolean {
    return false;
  }
}

export const kanjiQuiz = new KanjiQuiz();
