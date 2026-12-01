import {
  parseWords,
  spellingsByMeaning,
  type Word,
} from "../../domain/vocab/words";

/** 英単語のデータの取得と保持。英単語の画面を開いたときに読み込む */
class VocabWordsState {
  status = $state<"idle" | "loading" | "ready" | "error">("idle");
  list = $state.raw<Word[]>([]);
  errorMessage = $state("");
  byN = $derived(new Map(this.list.map((w) => [w.n, w])));
  /** 同じ訳を持つ単語のつづり（タイピングの正解） */
  spellings = $derived(spellingsByMeaning(this.list));
  max = $derived(this.list.reduce((m, w) => Math.max(m, w.n), 0));

  async load() {
    if (this.status === "loading" || this.status === "ready") return;
    this.status = "loading";
    try {
      const res = await fetch("/data/vocab.json", {
        credentials: "same-origin",
        cache: "no-cache",
      });
      if (res.status === 401) {
        location.href = `/login?next=${encodeURIComponent(location.pathname + location.hash)}`;
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { words, errors } = parseWords(await res.json());
      if (errors.length) console.warn("英単語のデータのエラー", errors);
      this.list = words;
      this.status = "ready";
    } catch (e) {
      this.errorMessage = e instanceof Error ? e.message : String(e);
      this.status = "error";
    }
  }

  get(id: string | number): Word | undefined {
    return this.byN.get(Number(id));
  }

  /** 範囲の中の単語（番号順） */
  inRange(from: number, to: number): Word[] {
    return this.list.filter((w) => w.n >= from && w.n <= to);
  }
}

export const vocabWords = new VocabWordsState();
