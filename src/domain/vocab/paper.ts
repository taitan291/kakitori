import { shuffle, type Rng } from "../random";
import type { TestKind, TestMode } from "./modes";
import {
  blankInfo,
  makeChoices,
  normalizeAnswer,
  normalizeTyped,
  partOfSpeech,
  type Word,
} from "./words";

/**
 * テスト用の1回分の問題（仕様書 13.4）。
 * 問題ごとに形（A・B・C）と、A の語群（単語の番号）を持つ。
 */
export interface VocabPaper {
  /** 回の記録に残すモード（小テスト形式なら exam） */
  mode: TestMode;
  numbers: number[];
  kinds: TestKind[];
  /** A の語群（単語の番号。B・C は空） */
  choices: number[][];
}

/** 小テスト形式の問題数（参考の小テストと同じ A 3・B 3・C 4） */
export const EXAM_LAYOUT: Readonly<Record<TestKind, number>> = {
  tchoose: 3,
  tfill: 3,
  tmean: 4,
};
export const EXAM_SIZE =
  EXAM_LAYOUT.tchoose + EXAM_LAYOUT.tfill + EXAM_LAYOUT.tmean;

/** 小テストの A の語群は、A の問題数より2語多くする（参考の小テストは3問に5語） */
const EXAM_EXTRA_CHOICES = 2;
const MIN_CHOICES = 3;
/** A だけのテストの、1問ごとの語群の語数（2026-12-02 ユーザー要望で 4→3） */
export const SINGLE_CHOICES = 3;

/** n 問を A・B・C に分ける。10問なら 3・3・4。少ないときは同じ割合で、C を多めに */
export function examCounts(n: number): Record<TestKind, number> {
  if (n >= EXAM_SIZE) return { ...EXAM_LAYOUT };
  const a = Math.floor((n * EXAM_LAYOUT.tchoose) / EXAM_SIZE);
  const b = Math.floor((n * EXAM_LAYOUT.tfill) / EXAM_SIZE);
  return { tchoose: a, tfill: b, tmean: n - a - b };
}

/**
 * 語群に足すまぎらわしい語。答えと品詞が同じものを優先し、つづりの重ならないものを選ぶ。
 * 範囲の中で足りなければ、範囲の外の近い番号から選ぶ。
 */
function distractors(
  answers: readonly Word[],
  avoid: ReadonlySet<number>,
  count: number,
  rangeWords: readonly Word[],
  allWords: readonly Word[],
  rng: Rng,
): Word[] {
  const used = new Set(answers.map((w) => normalizeAnswer(w.en)));
  const out: Word[] = [];
  const take = (list: readonly Word[]) => {
    for (const c of list) {
      if (out.length >= count) return;
      const key = normalizeAnswer(c.en);
      if (avoid.has(c.n) || used.has(key)) continue;
      used.add(key);
      out.push(c);
    }
  };
  const poss = new Set(answers.map((w) => partOfSpeech(w.ja)));
  take(
    shuffle(rangeWords, rng).sort(
      (x, y) =>
        Number(poss.has(partOfSpeech(y.ja))) -
        Number(poss.has(partOfSpeech(x.ja))),
    ),
  );
  if (out.length < count) {
    const center = answers[0]?.n ?? 0;
    const inRange = new Set(rangeWords.map((x) => x.n));
    take(
      allWords
        .filter((c) => !inRange.has(c.n))
        .sort((x, y) => Math.abs(x.n - center) - Math.abs(y.n - center)),
    );
  }
  return out;
}

/**
 * テストの1回分を作る。words は出題する単語（出す順。例文に語があるものだけ）。
 * - 小テスト形式（exam）: 先頭の10語（足りなければ全部）を A・B・C の順に分ける。A は語群を1つ共有する。
 * - A・B・C だけのテスト: すべてをその形にする。A は1問ごとに3語の語群。
 */
export function buildPaper(
  mode: TestMode,
  words: readonly Word[],
  rangeWords: readonly Word[],
  allWords: readonly Word[],
  rng: Rng,
): VocabPaper {
  if (mode !== "exam") {
    return {
      mode,
      numbers: words.map((w) => w.n),
      kinds: words.map(() => mode),
      choices: words.map((w) =>
        mode === "tchoose"
          ? makeChoices(w, "je", rangeWords, allWords, rng, SINGLE_CHOICES).map(
              (c) => c.n,
            )
          : [],
      ),
    };
  }
  const list = words.slice(0, EXAM_SIZE);
  const counts = examCounts(list.length);
  const a = list.slice(0, counts.tchoose);
  const b = list.slice(a.length, a.length + counts.tfill);
  const c = list.slice(a.length + b.length);
  const box = a.length
    ? shuffle(
        [
          ...a,
          ...distractors(
            a,
            new Set(list.map((w) => w.n)),
            Math.max(MIN_CHOICES - a.length, EXAM_EXTRA_CHOICES),
            rangeWords,
            allWords,
            rng,
          ),
        ],
        rng,
      ).map((w) => w.n)
    : [];
  return {
    mode,
    numbers: [...a, ...b, ...c].map((w) => w.n),
    kinds: [
      ...a.map(() => "tchoose" as const),
      ...b.map(() => "tfill" as const),
      ...c.map(() => "tmean" as const),
    ],
    choices: [...a.map(() => box), ...b.map(() => []), ...c.map(() => [])],
  };
}

/** 問題の正しい答え。A・B は例文の中の形、C は日本語の訳 */
export function expectedAnswer(w: Word, kind: TestKind): string {
  if (kind === "tmean") return w.ja;
  return blankInfo(w)?.answer ?? w.en;
}

/** 訳を、1つずつの意味に分ける（品詞・かっこ・〜を除く） */
export function meaningList(ja: string): string[] {
  return ja
    .normalize("NFKC")
    .replace(/【[^】]*】/g, ",")
    .replace(/\([^)]*\)|\[[^\]]*\]|〔[^〕]*〕|《[^》]*》/g, "")
    .split(/[,、;/・]/)
    .map((s) => s.replace(/[~〜～…]/g, "").replace(/\s+/g, ""))
    .filter((s) => s.length > 0);
}

/** 日本語の比べ方: 空白・終わりの「する・な・に・の・だ」をそろえる */
const coreJa = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[\s~〜～…。.]/g, "")
    .replace(/(する|な|に|の|だ|である)$/, "");

/**
 * キーボードで答えた問題の自動の○×。
 * A・B はつづりが例文の中の形と一致すれば○、違えば×。
 * C は訳のどれかと一致すれば○。一致しなければ null（自分で○×を付ける）。
 */
export function autoGrade(
  w: Word,
  kind: TestKind,
  typed: string,
): boolean | null {
  const v = typed.trim();
  if (!v) return false;
  if (kind !== "tmean")
    return normalizeTyped(v) === normalizeTyped(expectedAnswer(w, kind));
  const t = coreJa(v);
  if (!t) return false;
  return meaningList(w.ja).some((m) => coreJa(m) === t) ? true : null;
}
