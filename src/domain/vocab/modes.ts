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
 * 名前の付け方（2026-12-03 ユーザー要望。文章だと分かりにくいので、ひと目でわかる短い名前にした）:
 * title は「（記号）形（答え方）」。例「A 空欄（4択）」「C 意味（書く）」「英→日（4択）」。
 * 記号は小テストの A・B・C。形は A＝空欄（英文の空欄に入る語）、B＝和訳（和訳を見て空欄に入る語）、C＝意味（太字の語の意味）。
 * 答え方は 4択・書く（手書きかキーボード）・覚える（カード）・紙面（小テスト）。
 * ホームのボタンは記号（mark）・形（label）・答え方（how）を分けて大きく出し、description は読み上げと補足に使う。
 */
export type AnswerHow = "4択" | "書く" | "覚える" | "紙面" | "打つ";

/**
 * 名前の付け方（2026-12-03 ユーザー要望で統一）:
 * title は「（A・B・C の記号）＋何を＋どう答えるか」。答え方は 選ぶ（4択）・書く（手書きかキーボード）・覚える（カード）・打つ（前の形）。
 * A は「空欄に入る英単語」、B は「和訳つきの空欄に入る英単語」、C は「太字の英単語の意味」にそろえる。
 * short は「（記号）＋問うもの・答え方」。description は「〜を見て、〜を〜」。
 */
export interface ModeInfo {
  id: VocabMode;
  category: ModeCategory;
  /** 「（記号）形（答え方）」。見出し・結果・統計に出す */
  title: string;
  /** 記号＋形（例: A 空欄）。問題ごとの札に出す */
  short: string;
  /** 小テストの A・B・C の記号（ないモードは null） */
  mark: "A" | "B" | "C" | null;
  /** 形（空欄・和訳・意味・英→日・日→英・カード・小テスト） */
  label: string;
  how: AnswerHow;
  description: string;
}

function info(
  id: VocabMode,
  category: ModeCategory,
  mark: ModeInfo["mark"],
  label: string,
  how: AnswerHow,
  description: string,
  title = `${mark ? `${mark} ` : ""}${label}（${how}）`,
): ModeInfo {
  const short = `${mark ? `${mark} ` : ""}${label}`;
  return { id, category, title, short, mark, label, how, description };
}

export const MODE_INFO: Record<VocabMode, ModeInfo> = {
  exam: info(
    "exam",
    "quiz",
    null,
    "小テスト",
    "紙面",
    "A 3問・B 3問・C 4問の10問を範囲から作り、いつもの小テストと同じ紙面に書く",
  ),
  tchoose: info(
    "tchoose",
    "practice",
    "A",
    "空欄",
    "書く",
    "英文の空欄に入る英単語を語群から選び、文に合う形にして書く",
  ),
  tfill: info(
    "tfill",
    "practice",
    "B",
    "和訳",
    "書く",
    "英文と和訳を見て、空欄に入る英単語を書く",
  ),
  tmean: info(
    "tmean",
    "practice",
    "C",
    "意味",
    "書く",
    "英文の太字の英単語の意味を日本語で書く",
  ),
  fmc: info(
    "fmc",
    "test",
    "A",
    "空欄",
    "4択",
    "英文の空欄に入る英単語を4つから選ぶ",
  ),
  fmcja: info(
    "fmcja",
    "test",
    "B",
    "和訳",
    "4択",
    "英文と和訳を見て、空欄に入る英単語を4つから選ぶ",
  ),
  smc: info(
    "smc",
    "test",
    "C",
    "意味",
    "4択",
    "英文の太字の英単語の意味を4つから選ぶ",
  ),
  flash: info(
    "flash",
    "practice",
    null,
    "カード",
    "覚える",
    "表の英単語を見て意味を思い出し、裏の意味と例文で確かめる",
    "カード",
  ),
  ej: info(
    "ej",
    "practice",
    null,
    "英→日",
    "4択",
    "英単語を見て、意味を4つから選ぶ",
  ),
  je: info(
    "je",
    "practice",
    null,
    "日→英",
    "4択",
    "意味を見て、英単語を4つから選ぶ",
  ),
  write: info(
    "write",
    "legacy",
    null,
    "書き取り",
    "書く",
    "意味と例文を見て、英単語を書く",
    "書き取り（前の形）",
  ),
  type: info(
    "type",
    "legacy",
    null,
    "タイピング",
    "打つ",
    "意味を見て、英単語を打つ",
    "タイピング（前の形）",
  ),
  fill: info(
    "fill",
    "legacy",
    null,
    "穴埋め",
    "打つ",
    "例文を見て、空欄に入る英単語を打つ",
    "穴埋め（前の形）",
  ),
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
