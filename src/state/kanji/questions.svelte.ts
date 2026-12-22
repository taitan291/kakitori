import { errorText } from "../../domain/format";
import { parseQuestions } from "../../domain/kanji/questions";
import type { KanjiTest } from "../../domain/tests";
import type { Question, QuestionId } from "../../domain/types";
import { fetchData, LoginRedirect } from "../fetch-data";
import { loadChoice, loadTestIndex, saveChoice } from "../test-index";

const TEST_KEY = "kanji-study:kanji-test";
/** テストを1つも選んでいないことを保存するときの値 */
const NONE = "none";

/** 問題データの取得と保持（設計計画書 4.2 state） */
class QuestionsState {
  status = $state<"idle" | "loading" | "ready" | "error">("idle");
  /** すべてのテストの問題 */
  all = $state.raw<Question[]>([]);
  /** 漢字のテスト（新しい順。仕様書 9.6） */
  tests = $state.raw<KanjiTest[]>([]);
  /** 選んでいるテストのID（いくつでも）。null は「すべてのテスト」、空は「1つも選んでいない」 */
  testIds = $state.raw<readonly string[] | null>(
    parseTestIds(loadChoice(TEST_KEY)),
  );
  errorMessage = $state("");
  /**
   * 選んでいるテスト（新しい順）。すべてのテストを選んでいるときと、覚えているIDが
   * どれも一覧にないときは null（「すべて」として扱う）。1つも選んでいなければ空
   */
  selectedTests = $derived.by((): KanjiTest[] | null => {
    const ids = this.testIds;
    if (!ids) return null;
    if (ids.length === 0) return [];
    const picked = this.tests.filter((t) => ids.includes(t.id));
    return picked.length === 0 || picked.length === this.tests.length
      ? null
      : picked;
  });
  /** テストのチェックを全部外している（出題・復習・練習・一覧・統計に進めない） */
  noneSelected = $derived(this.selectedTests?.length === 0);
  /** 出題・一覧・復習・練習・統計で使う問題（選んでいるテストの問題） */
  list = $derived.by(() => {
    const ts = this.selectedTests;
    if (!ts) return this.all;
    const rounds = new Set(ts.flatMap((t) => t.rounds));
    return this.all.filter((q) => rounds.has(q.round));
  });
  /** テストをしぼっているときは、その問題のID。「すべて」なら null（記録をしぼらない） */
  scope = $derived(
    this.selectedTests ? new Set(this.list.map((q) => q.id)) : null,
  );
  /** IDから問題を引く（テストを選んでいても、すべての問題から引く） */
  byId = $derived(new Map(this.all.map((q) => [q.id, q])));

  async load() {
    if (this.status === "loading" || this.status === "ready") return;
    this.status = "loading";
    try {
      const [raw, index] = await Promise.all([
        fetchData("/data/questions.json", (raw) => this.setQuestions(raw)),
        loadTestIndex((index) => (this.tests = index.kanji)),
      ]);
      this.setQuestions(raw);
      this.tests = index.kanji;
      this.status = "ready";
    } catch (e) {
      if (e instanceof LoginRedirect) return;
      this.errorMessage = errorText(e);
      this.status = "error";
    }
  }

  private setQuestions(raw: unknown) {
    const { questions, errors } = parseQuestions(raw);
    if (errors.length) console.warn("問題データのエラー", errors);
    this.all = questions;
  }

  /** そのテストを選んでいるか（「すべて」のときはどれも選んでいる） */
  isSelected(id: string): boolean {
    const ts = this.selectedTests;
    return !ts || ts.some((t) => t.id === id);
  }

  /** テストを選ぶ（null は「すべてのテスト」、空は「1つも選ばない」） */
  selectTests(ids: readonly string[] | null) {
    const known = ids?.filter((id) => this.tests.some((t) => t.id === id));
    if (!known || known.length === this.tests.length) {
      this.testIds = null;
      saveChoice(TEST_KEY, null);
    } else {
      this.testIds = known;
      saveChoice(TEST_KEY, known.length ? known.join(",") : NONE);
    }
  }

  /** テストを1つ足す・外す（全部外してもよい） */
  toggleTest(id: string, on: boolean) {
    const current = this.tests
      .filter((t) => this.isSelected(t.id))
      .map((t) => t.id);
    this.selectTests(
      on ? [...new Set([...current, id])] : current.filter((x) => x !== id),
    );
  }

  get(id: QuestionId): Question | undefined {
    return this.byId.get(id);
  }
}

/**
 * 保存した選択（「,」区切りのテストID。前の形の1つだけのIDもそのまま読める）。
 * "none" は1つも選んでいない
 */
function parseTestIds(v: string | null): string[] | null {
  if (v === NONE) return [];
  const ids = v
    ?.split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  return ids && ids.length ? ids : null;
}

export const questions = new QuestionsState();
