import { parseQuestions } from "../../domain/kanji/questions";
import type { KanjiTest } from "../../domain/tests";
import type { Question, QuestionId } from "../../domain/types";
import { fetchData, LoginRedirect } from "../fetch-data";
import { loadChoice, loadTestIndex, saveChoice } from "../test-index";

const TEST_KEY = "kanji-study:kanji-test";

/** 問題データの取得と保持（設計計画書 4.2 state） */
class QuestionsState {
  status = $state<"idle" | "loading" | "ready" | "error">("idle");
  /** すべてのテストの問題 */
  all = $state.raw<Question[]>([]);
  /** 漢字のテスト（新しい順。仕様書 9.6） */
  tests = $state.raw<KanjiTest[]>([]);
  /** 選んでいるテストのID（いくつでも）。null は「すべてのテスト」 */
  testIds = $state.raw<readonly string[] | null>(
    parseTestIds(loadChoice(TEST_KEY)),
  );
  errorMessage = $state("");
  /**
   * 選んでいるテスト（新しい順）。すべてのテストを選んでいるときと、一覧にあるIDを
   * 1つも覚えていないときは null（「すべて」として扱う）
   */
  selectedTests = $derived.by(() => {
    const ids = this.testIds;
    if (!ids) return null;
    const picked = this.tests.filter((t) => ids.includes(t.id));
    return picked.length === 0 || picked.length === this.tests.length
      ? null
      : picked;
  });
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
        fetchData("/data/questions.json"),
        loadTestIndex(),
      ]);
      const { questions, errors } = parseQuestions(raw);
      if (errors.length) console.warn("問題データのエラー", errors);
      this.all = questions;
      this.tests = index.kanji;
      this.status = "ready";
    } catch (e) {
      if (e instanceof LoginRedirect) return;
      this.errorMessage = e instanceof Error ? e.message : String(e);
      this.status = "error";
    }
  }

  /** そのテストを選んでいるか（「すべて」のときはどれも選んでいる） */
  isSelected(id: string): boolean {
    const ts = this.selectedTests;
    return !ts || ts.some((t) => t.id === id);
  }

  /** テストを選ぶ（null は「すべてのテスト」） */
  selectTests(ids: readonly string[] | null) {
    const known = ids?.filter((id) => this.tests.some((t) => t.id === id));
    const all =
      !known || known.length === 0 || known.length === this.tests.length;
    this.testIds = all ? null : known;
    saveChoice(TEST_KEY, all ? null : known.join(","));
  }

  /** テストを1つ足す・外す。最後の1つは外さない（0個にはしない） */
  toggleTest(id: string, on: boolean) {
    const current = this.tests
      .filter((t) => this.isSelected(t.id))
      .map((t) => t.id);
    const next = on
      ? [...new Set([...current, id])]
      : current.filter((x) => x !== id);
    if (next.length === 0) return;
    this.selectTests(next);
  }

  get(id: QuestionId): Question | undefined {
    return this.byId.get(id);
  }
}

/** 保存した選択（「,」区切りのテストID。前の形の1つだけのIDもそのまま読める） */
function parseTestIds(v: string | null): string[] | null {
  const ids = v
    ?.split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  return ids && ids.length ? ids : null;
}

export const questions = new QuestionsState();
