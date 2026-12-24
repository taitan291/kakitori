import { errorText } from "../../domain/format";
import {
  cocetTestWords,
  pickedTests,
  pickedWords,
  picksLabel,
  type CocetTest,
  type TestPicks,
} from "../../domain/tests";
import {
  sanitizeVocabRange,
  type VocabRange,
} from "../../domain/vocab/records";
import { joinSentences, parseWords, type Word } from "../../domain/vocab/words";
import { fetchData, LoginRedirect } from "../fetch-data";
import { loadTestIndex } from "../test-index";
import { vocabSettings } from "./settings.svelte";

export interface VocabSelection {
  /** 範囲をテストから選んでいるときの、選んだテスト（新しい順）。番号で指定なら空 */
  tests: CocetTest[];
  /** 範囲の単語（番号順） */
  words: Word[];
  /** 範囲の説明（例: "1〜25"、"2026年 2年 後期期末 第1回（12月8日）"） */
  label: string;
}

/**
 * 英単語のデータの取得と保持。英単語のホームを早く出すため、単語・訳（vocab-words.json）を先に読み、
 * 大きい例文（vocab-sentences.json）はあとから読んで足す（仕様書 13.2）
 */
class VocabWordsState {
  status = $state<"idle" | "loading" | "ready" | "error">("idle");
  list = $state.raw<Word[]>([]);
  errorMessage = $state("");
  byN = $derived(new Map(this.list.map((w) => [w.n, w])));
  max = $derived(this.list.reduce((m, w) => Math.max(m, w.n), 0));
  /** COCET のテスト（新しい順。仕様書 9.6） */
  tests = $state.raw<CocetTest[]>([]);
  /** 例文まで読めたか。読めるまで、単語の ex・exja は空 */
  sentencesReady = $state(false);
  sentencesError = $state("");
  #rawWords: unknown = [];
  #rawSentences: unknown = null;
  #loadingSentences: Promise<boolean> | null = null;

  async load() {
    if (this.status === "loading" || this.status === "ready") return;
    this.status = "loading";
    try {
      const [raw, index] = await Promise.all([
        fetchData("/data/vocab-words.json", (raw) => {
          this.#rawWords = raw;
          this.build();
        }),
        loadTestIndex((index) => (this.tests = index.coset)),
      ]);
      this.#rawWords = raw;
      this.build();
      this.tests = index.coset;
      this.status = "ready";
      void this.loadSentences();
    } catch (e) {
      if (e instanceof LoginRedirect) return;
      this.errorMessage = errorText(e);
      this.status = "error";
    }
  }

  /** 例文を読む。読めたら true（読み込み中なら、それを待つ。失敗したあとに呼べばやり直す） */
  loadSentences(): Promise<boolean> {
    this.#loadingSentences ??= (async () => {
      this.sentencesError = "";
      try {
        this.#rawSentences = await fetchData(
          "/data/vocab-sentences.json",
          (raw) => {
            this.#rawSentences = raw;
            this.build();
          },
        );
        this.build();
        this.sentencesReady = true;
        return true;
      } catch (e) {
        this.#loadingSentences = null;
        if (!(e instanceof LoginRedirect)) this.sentencesError = errorText(e);
        return false;
      }
    })();
    return this.#loadingSentences;
  }

  private build() {
    const { words, errors } = parseWords(
      joinSentences(this.#rawWords, this.#rawSentences),
      { sentences: "optional" },
    );
    if (errors.length) console.warn("英単語のデータのエラー", errors);
    this.list = words;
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

  /** テストから選んだ単語（番号順。仕様書 9.6） */
  inPicks(picks: TestPicks): Word[] {
    return pickedWords(this.tests, picks).flatMap((n) => {
      const w = this.byN.get(n);
      return w ? [w] : [];
    });
  }

  /** 設定に保存した範囲（ホームで選んだもの）の単語 */
  selected(): VocabSelection {
    const { picks, range } = vocabSettings.value;
    if (picks) {
      const tests = pickedTests(this.tests, picks);
      if (tests.length > 0)
        return {
          tests,
          words: this.inPicks(picks),
          label: picksLabel(this.tests, picks),
        };
    }
    const r = sanitizeVocabRange(range, this.max);
    const words = this.inRange(r.from, r.to);
    return { tests: [], words, label: `${r.from}〜${r.to}` };
  }

  /** 選んだ単語（pool がなければ、範囲の中のすべて） */
  inPool(range: VocabRange, pool: readonly number[] | null): Word[] {
    return pool
      ? pool.flatMap((n) => this.byN.get(n) ?? [])
      : this.inRange(range.from, range.to);
  }

  /** 範囲の中の単語（番号順） */
  inRange(from: number, to: number): Word[] {
    return this.list.filter((w) => w.n >= from && w.n <= to);
  }
}

export const vocabWords = new VocabWordsState();
