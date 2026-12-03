/**
 * 英単語の出題のしかた（仕様書 13.3）。2026-12-02 に「テスト用」と「練習用」に組み直し、
 * 2026-12-03 にホームの分類を「小テスト」「テスト（4択）」「練習」に変えた。
 * 前の形のモード（write・type・fill）は、残っている記録を読むためと統計の名前のためだけに残す。
 */
export const VOCAB_MODES = [
  // 手書きかキーボードで答え、最後にまとめて採点する形（小テスト形式と、A・B・C を書く練習）
  "exam",
  "tchoose",
  "tfill",
  "tmean",
  // 選んで答える形（A・B・C の4択テストと、フラッシュカード・英⇔日の4択）
  "fmc",
  "fmcja",
  "smc",
  "flash",
  "ej",
  "je",
  // 前の形（新しくは始めない）
  "write",
  "type",
  "fill",
] as const;
export type VocabMode = (typeof VOCAB_MODES)[number];

export const isVocabMode = (v: unknown): v is VocabMode =>
  typeof v === "string" && (VOCAB_MODES as readonly string[]).includes(v);

/** テストの1問の形（参考の小テストの A・B・C） */
export const TEST_KINDS = ["tchoose", "tfill", "tmean"] as const;
export type TestKind = (typeof TEST_KINDS)[number];
export const isTestKind = (v: unknown): v is TestKind =>
  typeof v === "string" && (TEST_KINDS as readonly string[]).includes(v);

/** 手書きかキーボードで答え、最後にまとめて採点するモード（小テスト形式と、A・B・C を書く練習） */
export type TestMode = "exam" | TestKind;
export const isTestMode = (m: VocabMode): m is TestMode =>
  m === "exam" || isTestKind(m);

/** ホームの分類。quiz = 小テスト、test = テスト（4択）、practice = 練習 */
export type ModeCategory = "quiz" | "test" | "practice" | "legacy";

/**
 * 名前の付け方（2026-12-03 ユーザー要望で統一）:
 * title は「（A・B・C の記号）＋何を＋どう答えるか」。答え方は 選ぶ（4択）・書く（手書きかキーボード）・覚える（カード）・打つ（前の形）。
 * A は「空欄に入る英単語」、B は「和訳つきの空欄に入る英単語」、C は「太字の英単語の意味」にそろえる。
 * short は「（記号）＋問うもの・答え方」。description は「〜を見て、〜を〜」。
 */
export interface ModeInfo {
  id: VocabMode;
  category: ModeCategory;
  title: string;
  /** 短い名前（進み具合や採点画面の札に出す） */
  short: string;
  description: string;
}

export const MODE_INFO: Record<VocabMode, ModeInfo> = {
  exam: {
    id: "exam",
    category: "quiz",
    title: "小テストの10問を紙面に書く",
    short: "小テスト・書く",
    description:
      "A 3問・B 3問・C 4問の10問を範囲から作り、いつもの小テストと同じ紙面に書く",
  },
  tchoose: {
    id: "tchoose",
    category: "practice",
    title: "A 空欄に入る英単語を書く",
    short: "A 空欄・書く",
    description:
      "英文を見て、空欄に入る英単語を3つの語群から選び、文に合う形にして書く",
  },
  tfill: {
    id: "tfill",
    category: "practice",
    title: "B 和訳つきの空欄に入る英単語を書く",
    short: "B 和訳つき空欄・書く",
    description: "英文と和訳を見て、空欄に入る英単語を書く",
  },
  tmean: {
    id: "tmean",
    category: "practice",
    title: "C 太字の英単語の意味を書く",
    short: "C 太字の意味・書く",
    description: "英文を見て、太字の英単語の意味を日本語で書く",
  },
  flash: {
    id: "flash",
    category: "practice",
    title: "英単語の意味をカードで覚える",
    short: "カード・覚える",
    description: "表の英単語を見て意味を思い出し、裏の意味と例文で確かめる",
  },
  ej: {
    id: "ej",
    category: "practice",
    title: "英単語の意味を選ぶ",
    short: "英→日・選ぶ",
    description: "英単語を見て、意味を4つから選ぶ",
  },
  je: {
    id: "je",
    category: "practice",
    title: "意味に合う英単語を選ぶ",
    short: "日→英・選ぶ",
    description: "意味を見て、英単語を4つから選ぶ",
  },
  fmc: {
    id: "fmc",
    category: "test",
    title: "A 空欄に入る英単語を選ぶ",
    short: "A 空欄・選ぶ",
    description: "英文を見て、空欄に入る英単語を4つから選ぶ",
  },
  fmcja: {
    id: "fmcja",
    category: "test",
    title: "B 和訳つきの空欄に入る英単語を選ぶ",
    short: "B 和訳つき空欄・選ぶ",
    description: "英文と和訳を見て、空欄に入る英単語を4つから選ぶ",
  },
  smc: {
    id: "smc",
    category: "test",
    title: "C 太字の英単語の意味を選ぶ",
    short: "C 太字の意味・選ぶ",
    description: "英文を見て、太字の英単語の意味を4つから選ぶ",
  },
  write: {
    id: "write",
    category: "legacy",
    title: "意味に合う英単語を書く（前の形）",
    short: "前・書く",
    description: "意味と例文を見て、英単語を書く",
  },
  type: {
    id: "type",
    category: "legacy",
    title: "意味に合う英単語を打つ（前の形）",
    short: "前・打つ",
    description: "意味を見て、英単語を打つ",
  },
  fill: {
    id: "fill",
    category: "legacy",
    title: "空欄に入る英単語を打つ（前の形）",
    short: "前・空欄・打つ",
    description: "例文を見て、空欄に入る英単語を打つ",
  },
};

/** ホームに出すモード（分類ごと、決まった順） */
export const QUIZ_MODES: readonly VocabMode[] = ["exam"];
export const TEST_MODES: readonly VocabMode[] = ["fmc", "fmcja", "smc"];
export const PRACTICE_MODES: readonly VocabMode[] = [
  "flash",
  "ej",
  "je",
  "tchoose",
  "tfill",
  "tmean",
];

/** 例文の中に対象の語がないと出せないモード */
export const needsSentence = (m: VocabMode) =>
  m === "fill" || m === "fmc" || m === "fmcja" || m === "smc" || isTestMode(m);

/** 4択のモードと、選択肢の向き */
export function choiceDirection(m: VocabMode): "ej" | "je" | null {
  if (m === "ej" || m === "smc") return "ej";
  if (m === "je" || m === "fmc" || m === "fmcja") return "je";
  return null;
}
