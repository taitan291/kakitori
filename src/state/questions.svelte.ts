import { parseQuestions } from "../domain/questions";
import type { KanjiTest } from "../domain/tests";
import type { Question, QuestionId } from "../domain/types";
import { loadChoice, loadTestIndex, saveChoice } from "./test-index";

const TEST_KEY = "kanji-study:kanji-test";

/** 問題データの取得と保持（設計計画書 4.2 state） */
class QuestionsState {
  status = $state<"idle" | "loading" | "ready" | "error">("idle");
  /** すべてのテストの問題 */
  all = $state.raw<Question[]>([]);
  /** 漢字のテスト（新しい順。仕様書 9.6） */
  tests = $state.raw<KanjiTest[]>([]);
  /** 選んでいるテストのID。null は「すべてのテスト」 */
  testId = $state<string | null>(loadChoice(TEST_KEY));
  errorMessage = $state("");
  /** 選んでいるテスト（一覧にないIDを覚えていたら「すべて」として扱う） */
  test = $derived(this.tests.find((t) => t.id === this.testId) ?? null);
  /** 出題・一覧・復習・練習・統計で使う問題（選んでいるテストの問題） */
  list = $derived.by(() => {
    const t = this.test;
    if (!t) return this.all;
    const rounds = new Set(t.rounds);
    return this.all.filter((q) => rounds.has(q.round));
  });
  /** テストを選んでいるときは、その問題のID。「すべて」なら null（記録をしぼらない） */
  scope = $derived(this.test ? new Set(this.list.map((q) => q.id)) : null);
  /** IDから問題を引く（テストを選んでいても、すべての問題から引く） */
  byId = $derived(new Map(this.all.map((q) => [q.id, q])));

  async load() {
    if (this.status === "loading" || this.status === "ready") return;
    this.status = "loading";
    try {
      const [res, index] = await Promise.all([
        fetch("/data/questions.json", {
          credentials: "same-origin",
          cache: "no-cache",
        }),
        loadTestIndex(),
      ]);
      if (res.status === 401) {
        location.href = `/login?next=${encodeURIComponent(location.pathname + location.hash)}`;
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { questions, errors } = parseQuestions(await res.json());
      if (errors.length) console.warn("問題データのエラー", errors);
      this.all = questions;
      this.tests = index.kanji;
      this.status = "ready";
    } catch (e) {
      this.errorMessage = e instanceof Error ? e.message : String(e);
      this.status = "error";
    }
  }

  /** テストを選ぶ（null は「すべてのテスト」） */
  selectTest(id: string | null) {
    this.testId = id;
    saveChoice(TEST_KEY, id);
  }

  get(id: QuestionId): Question | undefined {
    return this.byId.get(id);
  }
}

export const questions = new QuestionsState();
