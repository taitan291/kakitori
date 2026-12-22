import { isObj } from "../guards";
import { shuffle, type Rng } from "../random";

/**
 * 英単語のデータ（仕様書 13.2）。COCET英単語（岩英語から移したもの）。
 * 本物は非公開リポジトリ kakitori-data の coset/coset.csv。
 */
export interface Word {
  /** 番号（1から） */
  n: number;
  /** 英単語（原形） */
  en: string;
  /** 品詞つきの訳（例: "【名】科学"） */
  ja: string;
  /** 例文 */
  ex: string;
  /** 例文の和訳 */
  exja: string;
  /** 例文の中での形（例: "Technology"、"studied"） */
  form: string;
  /** 発音記号（アメリカ英語、/ / なし。例: "ˈsɪstəm"）。なければ持たない */
  ipa?: string;
}

/** 英単語の問題ID。番号の文字列（例: "12"） */
export type WordId = string;

export const wordId = (w: Pick<Word, "n">): WordId => String(w.n);

export interface ParseWordsResult {
  words: Word[];
  errors: string[];
}

/** 最初に読む分（vocab-words.json）と、あとから読む例文（vocab-sentences.json） */
export type WordHead = Pick<Word, "n" | "en" | "ja" | "ipa">;
export type WordSentence = Pick<Word, "n" | "ex" | "exja" | "form">;

/** 単語の一覧を、最初に読む分と例文に分ける（ビルドで使う） */
export function splitSentences(words: readonly Word[]): {
  heads: WordHead[];
  sentences: WordSentence[];
} {
  return {
    heads: words.map(({ n, en, ja, ipa }) => ({
      n,
      en,
      ja,
      ...(ipa ? { ipa } : {}),
    })),
    sentences: words.map(({ n, ex, exja, form }) => ({ n, ex, exja, form })),
  };
}

/** splitSentences の逆。例文がまだない（配列でない）ときや、番号が合わない単語は、例文なしのまま返す */
export function joinSentences(heads: unknown, sentences: unknown): unknown {
  if (!Array.isArray(heads) || !Array.isArray(sentences)) return heads;
  const byN = new Map(
    (sentences as unknown[]).filter(isObj).map((s) => [s.n, s]),
  );
  return (heads as unknown[]).map((h) =>
    isObj(h) ? { ...byN.get(h.n), ...h } : h,
  );
}

const REQUIRED_FIELDS = ["en", "ja"] as const;
const SENTENCE_FIELDS = ["ex", "exja"] as const;

/**
 * 英単語のデータを検査し、番号順の一覧にする。不正なものはエラーに入れて除く。
 * sentences が "optional" なら、例文がまだない単語も空のまま残す
 */
export function parseWords(
  raw: unknown,
  { sentences = "required" }: { sentences?: "required" | "optional" } = {},
): ParseWordsResult {
  const fields =
    sentences === "required"
      ? [...REQUIRED_FIELDS, ...SENTENCE_FIELDS]
      : REQUIRED_FIELDS;
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const errors: string[] = [];
  if (!Array.isArray(raw))
    return { words: [], errors: ["英単語のデータが配列ではありません"] };
  const seen = new Set<number>();
  const words: Word[] = [];
  raw.forEach((v: unknown, i) => {
    if (typeof v !== "object" || v === null) {
      errors.push(`${i}番目がオブジェクトではありません`);
      return;
    }
    const o = v as Record<string, unknown>;
    const n = o.n;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1) {
      errors.push(`${i}番目: 番号 n が正の整数ではありません`);
      return;
    }
    if (seen.has(n)) {
      errors.push(`番号 ${n} が重複しています`);
      return;
    }
    const bad = fields.find((k) => !text(o[k]));
    if (bad) {
      errors.push(`番号 ${n}: ${bad} がありません`);
      return;
    }
    seen.add(n);
    const ipa =
      typeof o.ipa === "string" ? o.ipa.trim().replace(/^\/|\/$/g, "") : "";
    words.push({
      n,
      en: text(o.en),
      ja: text(o.ja),
      ex: text(o.ex),
      exja: text(o.exja),
      form: text(o.form) || text(o.en),
      ...(ipa ? { ipa } : {}),
    });
  });
  words.sort((a, b) => a.n - b.n);
  return { words, errors };
}

/** 訳の先頭の品詞（例: "【名】"）。なければ空文字 */
export function partOfSpeech(ja: string): string {
  return /^【[^】]*】/.exec(ja)?.[0] ?? "";
}

/** 訳を「品詞」と「本文」の部分に分ける（表示用） */
export function splitMeaning(
  ja: string,
): { pos: string | null; text: string }[] {
  const out: { pos: string | null; text: string }[] = [];
  const re = /【([^】]*)】/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(ja))) {
    if (m.index > last) out.push({ pos: null, text: ja.slice(last, m.index) });
    out.push({ pos: m[1] ?? "", text: "" });
    last = m.index + m[0].length;
  }
  if (last < ja.length) out.push({ pos: null, text: ja.slice(last) });
  return out;
}

/** 入力の比べ方: 全角半角をそろえ、前後の空白を除き、小文字にする */
export function normalizeAnswer(s: string): string {
  return normalizeTyped(s).toLowerCase();
}

/**
 * キーボードの答えの比べ方（2026-12-08 ユーザー要望で大文字小文字を区別する）。
 * 全角半角・前後の空白・空白の続き・’ と ' の違いは無視する
 */
export function normalizeTyped(s: string): string {
  return s.normalize("NFKC").replace(/[‘’]/g, "'").trim().replace(/\s+/g, " ");
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface Hit {
  start: number;
  length: number;
}

/** 例文の中で、その語が単語として出てくる位置（大文字小文字は区別しない） */
export function findHits(sentence: string, target: string): Hit[] {
  if (!target) return [];
  const re = new RegExp(`(^|[^A-Za-z])(${escapeRe(target)})(?![A-Za-z])`, "gi");
  const hits: Hit[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence))) {
    const start = m.index + (m[1]?.length ?? 0);
    hits.push({ start, length: m[2]?.length ?? 0 });
    if (re.lastIndex === m.index) re.lastIndex++;
  }
  return hits;
}

export interface BlankInfo {
  hits: Hit[];
  /** 例文の中の形（空欄の答え） */
  answer: string;
}

/** 例文の中の空欄にする場所。form、なければ en で探す。見つからなければ null */
export function blankInfo(w: Word): BlankInfo | null {
  for (const t of [w.form, w.en]) {
    const hits = findHits(w.ex, t);
    const first = hits[0];
    if (first)
      return {
        hits,
        answer: w.ex.slice(first.start, first.start + first.length),
      };
  }
  return null;
}

export interface SentencePart {
  text: string;
  /** 対象の語（空欄・強調にする部分） */
  target: boolean;
}

/** 例文を、対象の語とそれ以外に分ける。見つからなければ全体を1つで返す */
export function sentenceParts(w: Word): SentencePart[] {
  const b = blankInfo(w);
  if (!b) return [{ text: w.ex, target: false }];
  const parts: SentencePart[] = [];
  let pos = 0;
  for (const h of b.hits) {
    if (h.start > pos)
      parts.push({ text: w.ex.slice(pos, h.start), target: false });
    parts.push({ text: w.ex.slice(h.start, h.start + h.length), target: true });
    pos = h.start + h.length;
  }
  if (pos < w.ex.length) parts.push({ text: w.ex.slice(pos), target: false });
  return parts;
}

/** 同じ訳を持つ単語のつづり（タイピングでどれを打っても正解にする） */
export function spellingsByMeaning(
  words: readonly Word[],
): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const w of words) {
    const list = m.get(w.ja) ?? [];
    list.push(normalizeTyped(w.en));
    m.set(w.ja, list);
  }
  return m;
}

/**
 * 4択の選択肢（岩英語と同じ考え方）。正解と、訳もつづりも違う3語。
 * 範囲の中で品詞が同じものを優先し、足りなければ範囲の外の近い番号から選ぶ。
 */
export function makeChoices(
  w: Word,
  dir: "ej" | "je",
  rangeWords: readonly Word[],
  allWords: readonly Word[],
  rng: Rng,
  /** 正解を含む選択肢の数（4択は 4） */
  count = 4,
): Word[] {
  const key = dir === "ej" ? "ja" : "en";
  const others = count - 1;
  const used = new Set<string>([w[key]]);
  const out: Word[] = [];
  const take = (list: readonly Word[]) => {
    for (const c of list) {
      if (out.length >= others) return;
      if (c.n === w.n || c.ja === w.ja || used.has(c[key])) continue;
      used.add(c[key]);
      out.push(c);
    }
  };
  const pos = partOfSpeech(w.ja);
  const inRange = shuffle(rangeWords, rng).sort(
    (x, y) =>
      Number(partOfSpeech(y.ja) === pos) - Number(partOfSpeech(x.ja) === pos),
  );
  take(inRange);
  if (out.length < others) {
    const ns = new Set(rangeWords.map((x) => x.n));
    take(
      allWords
        .filter((c) => !ns.has(c.n))
        .sort((x, y) => Math.abs(x.n - w.n) - Math.abs(y.n - w.n)),
    );
  }
  return shuffle([w, ...out], rng);
}

/**
 * 打った答えが合っているか（タイピングと、書き取りをキーボードで答えたとき）。
 * 同じ訳を持つ単語のどれかと一致すれば正解。spellings は spellingsByMeaning の結果
 */
export function isTypedCorrect(
  w: Word,
  typed: string,
  spellings: ReadonlyMap<string, readonly string[]>,
): boolean {
  const v = normalizeTyped(typed);
  if (!v) return false;
  return (spellings.get(w.ja) ?? [normalizeTyped(w.en)]).includes(v);
}
