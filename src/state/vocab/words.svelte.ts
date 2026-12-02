import {
  cocetTestWords,
  quizLabel,
  testLabel,
  type CocetTest,
} from "../../domain/tests";
import { sanitizeVocabRange } from "../../domain/vocab/records";
import {
  parseWords,
  spellingsByMeaning,
  type Word,
} from "../../domain/vocab/words";
import { loadTestIndex } from "../test-index";
import { vocabSettings } from "./settings.svelte";

export interface VocabSelection {
  /** 範囲をテストで決めているときのテスト */
  test: CocetTest | null;
  /** 範囲の単語（番号順） */
  words: Word[];
  /** 範囲の説明（例: "1〜25"、"2026年 2年 後期期末 小テスト1・2"） */
  label: string;
}

/** 英単語のデータの取得と保持。英単語の画面を開いたときに読み込む */
class VocabWordsState {
  status = $state<"idle" | "loading" | "ready" | "error">("idle");
  list = $state.raw<Word[]>([]);
  errorMessage = $state("");
  byN = $derived(new Map(this.list.map((w) => [w.n, w])));
  /** 同じ訳を持つ単語のつづり（タイピングの正解） */
  spellings = $derived(spellingsByMeaning(this.list));
  max = $derived(this.list.reduce((m, w) => Math.max(m, w.n), 0));
  /** COCET のテスト（新しい順。仕様書 9.6） */
  tests = $state.raw<CocetTest[]>([]);

  async load() {
    if (this.status === "loading" || this.status === "ready") return;
    this.status = "loading";
    try {
      const [res, index] = await Promise.all([
        fetch("/data/vocab.json", {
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
      const { words, errors } = parseWords(await res.json());
      if (errors.length) console.warn("英単語のデータのエラー", errors);
      this.list = words;
      this.tests = index.coset;
      this.status = "ready";
    } catch (e) {
      this.errorMessage = e instanceof Error ? e.message : String(e);
      this.status = "error";
    }
  }

  get(id: string | number): Word | undefined {
    return this.byN.get(Number(id));
  }

  findTest(id: string | null): CocetTest | null {
    return this.tests.find((t) => t.id === id) ?? null;
  }

  /** テストの小テストの単語（番号順）。quizzes が null ならすべての小テスト */
  inTest(test: CocetTest, quizzes: readonly string[] | null): Word[] {
    return cocetTestWords(test, quizzes).flatMap((n) => {
      const w = this.byN.get(n);
      return w ? [w] : [];
    });
  }

  /** 設定に保存した範囲（ホームで選んだもの）の単語 */
  selected(): VocabSelection {
    const { test: id, quizzes, range } = vocabSettings.value;
    const test = this.findTest(id);
    if (test) {
      const names = test.quizzes
        .filter((q) => !quizzes || quizzes.includes(q.name))
        .map((q) => quizLabel(q.name).replace(/^小テスト/, ""));
      const all = !quizzes || names.length === test.quizzes.length;
      return {
        test,
        words: this.inTest(test, quizzes),
        label: `${testLabel(test)}${all ? "" : ` 小テスト${names.join("・")}`}`,
      };
    }
    const r = sanitizeVocabRange(range, this.max);
    const words = this.inRange(r.from, r.to);
    return { test: null, words, label: `${r.from}〜${r.to}` };
  }

  /** 範囲の中の単語（番号順） */
  inRange(from: number, to: number): Word[] {
    return this.list.filter((w) => w.n >= from && w.n <= to);
  }
}

export const vocabWords = new VocabWordsState();
