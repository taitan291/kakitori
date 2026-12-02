import { DEFAULT_CONFIG } from "../../domain/config";
import { computeReview, reviewBreakdown } from "../../domain/review";
import {
  overallStats,
  statsByQuestion,
  statsByRound,
  weakQuestions,
} from "../../domain/kanji/stats";
import type { Question, QuestionId } from "../../domain/types";
import type { Attempt, Session } from "../../domain/types";
import type { MergePlan } from "../../domain/backup";
import {
  addRecords,
  clearHistory,
  commitSession,
  loadHistory,
} from "../../storage/kanji/attempts-repo";

/** 解答記録の保持と、復習の派生値（設計計画書 4.2 state） */
class HistoryState {
  loaded = $state(false);
  attempts = $state.raw<Attempt[]>([]);
  sessions = $state.raw<Session[]>([]);
  review = $derived(
    computeReview(this.attempts, DEFAULT_CONFIG.graduateStreak),
  );
  breakdown = $derived(
    reviewBreakdown(this.review, DEFAULT_CONFIG.graduateStreak),
  );

  /**
   * 統計（仕様書 5.3）。問題データを受け取って計算する。
   * scope を渡すと、その問題の記録だけで計算する（テストを選んでいるとき。仕様書 9.6）
   */
  stats(
    questions: readonly Question[],
    scope: ReadonlySet<QuestionId> | null = null,
  ) {
    const attempts = scope
      ? this.attempts.filter((a) => scope.has(a.questionId))
      : this.attempts;
    const byQuestion = statsByQuestion(attempts, questions);
    return {
      byQuestion,
      byRound: statsByRound(attempts),
      overall: overallStats(attempts),
      weak: weakQuestions(byQuestion, DEFAULT_CONFIG.weakMinAttempts),
    };
  }

  /** scope の問題だけの、連続正解の回数ごとの件数 */
  breakdownIn(scope: ReadonlySet<QuestionId> | null): number[] {
    if (!scope) return this.breakdown;
    return reviewBreakdown(
      new Map([...this.review].filter(([id]) => scope.has(id))),
      DEFAULT_CONFIG.graduateStreak,
    );
  }

  async load() {
    const h = await loadHistory();
    this.attempts = h.attempts;
    this.sessions = h.sessions;
    this.loaded = true;
  }

  /** JSONの統合（仕様書 7.4）。planMerge で重複を除いたものだけを足す */
  async merge(plan: MergePlan) {
    await addRecords(plan.newSessions, plan.newAttempts);
    this.attempts = [...this.attempts, ...plan.newAttempts];
    this.sessions = [...this.sessions, ...plan.newSessions];
  }

  /** 統計データをクリア（仕様書 7.7）。未完了の回の手書きも消える */
  async clear() {
    await clearHistory();
    this.attempts = [];
    this.sessions = [];
  }

  /** 採点の確定を保存して反映する */
  async commit(session: Session, attempts: Attempt[]) {
    await commitSession(session, attempts);
    this.attempts = [...this.attempts, ...attempts];
    this.sessions = [...this.sessions, session];
  }
}

export const history = new HistoryState();
