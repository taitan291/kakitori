/** 英単語の出題のしかた（仕様書 13.3）。write 以外は岩英語から引き継いだもの */
export const VOCAB_MODES = [
  "write",
  "flash",
  "type",
  "ej",
  "je",
  "fill",
  "fmc",
  "smc",
] as const;
export type VocabMode = (typeof VOCAB_MODES)[number];

export const isVocabMode = (v: unknown): v is VocabMode =>
  typeof v === "string" && (VOCAB_MODES as readonly string[]).includes(v);

export type ModeCategory = "write" | "word" | "sent";

export interface ModeInfo {
  id: VocabMode;
  category: ModeCategory;
  title: string;
  description: string;
}

export const MODE_INFO: Record<VocabMode, ModeInfo> = {
  write: {
    id: "write",
    category: "write",
    title: "手書きの書き取り",
    description:
      "意味と例文を見て英単語を書き、最後にまとめて○×で採点（1問ずつキーボードにも切り替えられる）",
  },
  flash: {
    id: "flash",
    category: "word",
    title: "フラッシュカード",
    description: "表：英単語 → 裏：日本語訳＋例文",
  },
  type: {
    id: "type",
    category: "word",
    title: "タイピング",
    description: "日本語の意味を見て英単語を打ち込む",
  },
  ej: {
    id: "ej",
    category: "word",
    title: "4択クイズ（英→日）",
    description: "英単語を見て正しい日本語を選ぶ",
  },
  je: {
    id: "je",
    category: "word",
    title: "4択クイズ（日→英）",
    description: "日本語の意味から正しい英単語を選ぶ",
  },
  fill: {
    id: "fill",
    category: "sent",
    title: "文章の穴埋め",
    description: "例文の空欄に入る英単語を打ち込む（文中の形で）",
  },
  fmc: {
    id: "fmc",
    category: "sent",
    title: "文章から適語を選択",
    description: "例文の空欄に入る英単語を4つから選ぶ",
  },
  smc: {
    id: "smc",
    category: "sent",
    title: "文章から意味を選択",
    description: "例文の中の単語の意味を4つから選ぶ",
  },
};

export const CATEGORIES: { id: ModeCategory; title: string; sub: string }[] = [
  { id: "write", title: "書き取り", sub: "手で書いて覚える" },
  { id: "word", title: "単語", sub: "単語だけで練習" },
  { id: "sent", title: "文章", sub: "例文の中で練習" },
];

/** 例文の中に対象の語がないと出せないモード */
export const needsSentence = (m: VocabMode) =>
  m === "fill" || m === "fmc" || m === "smc";

/** 4択のモードと、選択肢の向き */
export function choiceDirection(m: VocabMode): "ej" | "je" | null {
  if (m === "ej" || m === "smc") return "ej";
  if (m === "je" || m === "fmc") return "je";
  return null;
}
