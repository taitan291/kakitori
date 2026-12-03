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
    title: "小テスト形式",
    short: "小テスト",
    description:
      "いつもの小テストと同じ形の1回分（A 3問・B 3問・C 4問の10問）を範囲から作り、紙面に書いて解く",
  },
  tchoose: {
    id: "tchoose",
    category: "practice",
    title: "A 語群から選んで書く",
    short: "A 語群",
    description: "英文の空欄に入る語を3つの語群から選び、文に合う形にして書く",
  },
  tfill: {
    id: "tfill",
    category: "practice",
    title: "B 和訳つきの穴埋めを書く",
    short: "B 穴埋め",
    description: "日本語に合うように、英文の空欄に単語を書く",
  },
  tmean: {
    id: "tmean",
    category: "practice",
    title: "C 太字の単語の意味を書く",
    short: "C 意味",
    description: "英文の太字の単語の意味を日本語で書く",
  },
  flash: {
    id: "flash",
    category: "practice",
    title: "フラッシュカード",
    short: "カード",
    description: "表：英単語 → 裏：日本語訳＋例文",
  },
  ej: {
    id: "ej",
    category: "practice",
    title: "4択（英→日）",
    short: "4択 英→日",
    description: "英単語を見て正しい日本語を選ぶ",
  },
  je: {
    id: "je",
    category: "practice",
    title: "4択（日→英）",
    short: "4択 日→英",
    description: "日本語の意味から正しい英単語を選ぶ",
  },
  fmc: {
    id: "fmc",
    category: "test",
    title: "A 空欄に入る語（4択）",
    short: "4択 A 空欄",
    description: "英文の空欄に入る英単語を4つから選ぶ",
  },
  fmcja: {
    id: "fmcja",
    category: "test",
    title: "B 和訳つきの空欄（4択）",
    short: "4択 B 和訳つき",
    description: "和訳を見ながら、英文の空欄に入る英単語を4つから選ぶ",
  },
  smc: {
    id: "smc",
    category: "test",
    title: "C 太字の単語の意味（4択）",
    short: "4択 C 意味",
    description: "英文の太字の単語の意味を4つから選ぶ",
  },
  write: {
    id: "write",
    category: "legacy",
    title: "手書きの書き取り（前の形）",
    short: "書き取り",
    description: "意味と例文を見て英単語を書く",
  },
  type: {
    id: "type",
    category: "legacy",
    title: "タイピング（前の形）",
    short: "タイピング",
    description: "日本語の意味を見て英単語を打ち込む",
  },
  fill: {
    id: "fill",
    category: "legacy",
    title: "文章の穴埋め（前の形）",
    short: "穴埋め",
    description: "例文の空欄に入る英単語を打ち込む",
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
