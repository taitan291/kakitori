import type { Word } from "./words";

/**
 * 訳（ja）の読み取りと、C（意味）の答えの判定。
 * 2026-12-08 ユーザー要望「テストの日本語を基準する問題は問題に適した回答じゃないとダメ」:
 * 辞書の訳がいくつもあっても、例文の中で使われている意味（例文の和訳に出てくる訳）だけを正解にする。
 */

/** 品詞ごとの訳のまとまり（例: 【名】順序，命令 → { pos: "名", items: ["順序", "命令"] }） */
export interface Sense {
  pos: string;
  /** 1つずつの訳（表示用。かっこはそのまま） */
  items: string[];
}

/**
 * 品詞の印。【名】の形と、データに混ざっている「（全角空白）名 支持」「接 ～だけれども」のような裸の1文字の形。
 * 裸の形は、先頭・空白・ひらがな・閉じかっこのあとで、空白か開きかっこが続くものだけ
 */
const POS_RE =
  /【([^】]*)】|(?<=^|[\s\p{Script=Hiragana}）)】])([名形副接前代自他動])(?=[\s（(])/gu;

const ITEM_SEP = /[,，、;；/／]/;

/** 訳を品詞ごとに分ける。品詞の印より前の日本語は品詞なし（""）にする */
export function senses(ja: string): Sense[] {
  const out: Sense[] = [];
  const push = (pos: string, text: string) => {
    const items = text
      .split(ITEM_SEP)
      .map((s) => s.trim())
      .filter((s) => /[^\s~〜～…]/.test(s));
    if (items.length) out.push({ pos, items });
  };
  let pos = "";
  let last = 0;
  let m: RegExpExecArray | null;
  POS_RE.lastIndex = 0;
  while ((m = POS_RE.exec(ja))) {
    const before = ja.slice(last, m.index);
    // 先頭の発音記号の切れ端（"dáirekt］" など）は捨てる
    if (out.length || pos || /[\u3040-\u30ff\u4e00-\u9fff]/.test(before))
      push(pos, before);
    pos = m[1] ?? m[2] ?? "";
    last = m.index + m[0].length;
  }
  push(pos, ja.slice(last));
  return out;
}

/** すべての訳（品詞の順のまま） */
export const meaningItems = (ja: string): string[] =>
  senses(ja).flatMap((s) => s.items);

/** 日本語の比べ方: 全角半角・空白・～・終わりの「する・な・に・の・だ・である」をそろえる */
export const coreJa = (s: string): string =>
  s
    .normalize("NFKC")
    .replace(/[\s~〜～…。.]/g, "")
    .replace(/(する|な|に|の|だ|である)$/, "");

const HIRA = /\p{Script=Hiragana}/u;
const isHira = (ch: string | undefined) => !!ch && HIRA.test(ch);

/**
 * 1つの訳の言い方。かっこを除いたものと、「計画（プロジェクト）」「等級（成績）をつける」の
 * かっこの中を使ったもの（プロジェクト・成績をつける）。「（鐘などを）」のような説明のかっこは使わない
 */
export function itemVariants(item: string): string[] {
  const s = item.normalize("NFKC");
  const base = s.replace(/\([^)]*\)|\[[^\]]*\]|〔[^〕]*〕|《[^》]*》/g, "");
  const out = [base];
  const alt = s.replace(
    /([^\p{Script=Hiragana}()~〜～]+)\(([^)~〜～]+)\)/u,
    (all, _x: string, y: string) => (/など/.test(y) ? all : y),
  );
  if (alt !== s) out.push(alt.replace(/\([^)]*\)/g, ""));
  return out.map((v) => v.trim()).filter((v) => coreJa(v));
}

/**
 * 例文の和訳から探すための、訳の語幹。前の「～に」「～を」と、送りがなを除く。
 * ひらがなだけの訳は、4文字以上なら最後の1文字だけ除く（うらやむ → うらや、むしろ → むしろ）
 */
export function meaningStem(v: string): string {
  let s = coreJa(v);
  if (/[^\p{Script=Hiragana}]/u.test(s)) {
    s = s.replace(/^\p{Script=Hiragana}+(?=[^\p{Script=Hiragana}])/u, "");
    s = s.replace(/\p{Script=Hiragana}+$/u, "");
  } else if (s.length >= 4) {
    s = s.slice(0, -1);
  }
  return s;
}

/** 和訳と突き合わせる形。前の「～に」「～を」と、形の変わる「する・である・だ」を除く */
function matchText(v: string): string {
  const s = v
    .normalize("NFKC")
    .replace(/[\s~〜～…。.]/g, "")
    .replace(/(する|である|だ)$/, "");
  return /[^\p{Script=Hiragana}]/u.test(s)
    ? s.replace(/^\p{Script=Hiragana}+(?=[^\p{Script=Hiragana}])/u, "")
    : s;
}

interface Span {
  start: number;
  length: number;
}

const pureHiragana = (s: string) => !/[^\p{Script=Hiragana}]/u.test(s);

/**
 * 1つの訳が和訳に出てくるか。語幹のところから、訳の形が最後の1文字（活用で変わるところ）を除いて
 * 続いていれば出てくるとみなす（落ちる → 落ちた、急ぐ → 急いだ は出てくる、落とす → 落ちた は出てこない）。
 * 漢字1文字の語幹はすぐあとがひらがなのときだけ、ひらがなだけの語幹は2文字以上のときだけ。
 * score は一致した長さ（長いほど、その訳らしい）。同じ長さなら最後まで一致した方を上にする
 */
function matchItem(
  exja: string,
  item: string,
): { score: number; spans: Span[] } | null {
  let best: { score: number; spans: Span[] } | null = null;
  for (const v of itemVariants(item)) {
    const stem = meaningStem(v);
    const text = matchText(v);
    if (!stem || !text.startsWith(stem)) continue;
    if (pureHiragana(stem) && stem.length < 2) continue;
    const spans: Span[] = [];
    let score = 0;
    for (let i = exja.indexOf(stem); i >= 0; i = exja.indexOf(stem, i + 1)) {
      if (stem.length === 1 && !isHira(exja[i + 1])) continue;
      let len = stem.length;
      while (len < text.length && exja[i + len] === text[len]) len++;
      if (len < text.length - 1) continue;
      spans.push({ start: i, length: len });
      // 同じ長さなら、訳の形が最後まで一致した方（答え → 答えが は、答える より上）
      score = Math.max(score, len * 2 + (len === text.length ? 1 : 0));
    }
    if (spans.length && (!best || score > best.score)) best = { score, spans };
  }
  return best;
}

/** 例文の中の意味と、和訳の中のその場所 */
function findContext(w: Pick<Word, "ja" | "exja">): {
  items: string[];
  spans: Span[];
} {
  const exja = w.exja.normalize("NFKC");
  const items = meaningItems(w.ja);
  if (items.length < 2) return { items: [], spans: [] };
  const found = items.flatMap((it) => {
    const m = matchItem(exja, it);
    return m ? [{ it, m }] : [];
  });
  const top = Math.max(0, ...found.map((x) => x.m.score));
  const keep = found.filter((x) => x.m.score === top);
  // 「変数」と「変数の」のように、比べ方が同じ訳はいっしょに正解にする
  const cores = new Set(keep.map((x) => coreJa(x.it)));
  return {
    items: items.filter(
      (it) => keep.some((x) => x.it === it) || cores.has(coreJa(it)),
    ),
    spans: keep.flatMap((x) => x.m.spans),
  };
}

/**
 * 例文の中で使われている意味（訳のうち、例文の和訳に出てくるもの）。
 * いくつも出てくるときは、いちばん長く一致したもの。見つからなければ空（そのときは、どの訳も正解にする）
 */
export function contextMeanings(w: Pick<Word, "ja" | "exja">): string[] {
  return findContext(w).items;
}

/**
 * 正しい答えとして出す、例文の中の意味（sep でつなぐ）。比べ方が同じものは短い方だけ。
 * 例文の中の意味が分からなければ null
 */
export function contextLabel(
  w: Pick<Word, "ja" | "exja">,
  sep = "，",
): string | null {
  const byCore = new Map<string, string>();
  for (const it of contextMeanings(w)) {
    const k = coreJa(it.replace(/\([^)]*\)|（[^）]*）/g, ""));
    const prev = byCore.get(k);
    if (prev === undefined || it.length < prev.length) byCore.set(k, it);
  }
  return byCore.size ? [...byCore.values()].join(sep) : null;
}

/**
 * C（意味）の、キーボードで打った答えの自動の○×。
 * - 例文の中の意味（contextMeanings）と同じなら○。
 * - 辞書のほかの訳と同じなら×（例文に合わない意味）。例文の中の意味が分からない単語は、どの訳でも○。
 * - どの訳とも違えば null（自分で○×を付ける）。
 */
export function gradeMeaning(
  w: Pick<Word, "ja" | "exja">,
  typed: string,
): boolean | null {
  const t = coreJa(typed);
  if (!t) return false;
  const same = (it: string) => itemVariants(it).some((v) => coreJa(v) === t);
  const hits = meaningItems(w.ja).filter(same);
  if (!hits.length) return null;
  const ctx = contextMeanings(w);
  if (!ctx.length) return true;
  return hits.some((it) => ctx.includes(it));
}

/** 和訳の中で、例文の中の意味にあたる場所（強調用）。見つからなければ空 */
export function contextHits(w: Pick<Word, "ja" | "exja">): Span[] {
  // NFKC で長さが変わると位置がずれるので、そのときは強調しない
  if (w.exja.normalize("NFKC").length !== w.exja.length) return [];
  const hits = [...findContext(w).spans].sort(
    (a, b) => a.start - b.start || b.length - a.length,
  );
  const out: Span[] = [];
  for (const h of hits) {
    const prev = out[out.length - 1];
    if (prev && h.start < prev.start + prev.length) continue;
    out.push(h);
  }
  return out;
}
