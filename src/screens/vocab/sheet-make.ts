import type { VocabPaper } from "../../domain/vocab/paper";
import type { VocabRange } from "../../domain/vocab/records";
import { layoutSheet, type SheetLayout } from "../../domain/vocab/sheet";
import { vocabWords } from "../../state/vocab/words.svelte";
import { canvasMeasure, loadSheetFonts } from "./sheet-render";

/** 小テスト形式の紙面を作る（仕様書 13.4.1）。使う文字のフォントを読んでから文字の幅を測る */
export async function makeSheet(
  paper: VocabPaper,
  subtitle: string,
): Promise<SheetLayout> {
  const words = paper.numbers
    .concat(paper.choices.flat())
    .map((n) => vocabWords.get(n));
  const text =
    "COCET 小テスト各空所にあてはまる単語をあとのリストから一つずつ選び、()に書き入れなさい。ただし、必要があれば適切な形にかえなさい。日本語に合うように下線部をそれぞれ日本語にしなさい①②③④⑤⑥⑦⑧⑨⑩〜/" +
    subtitle +
    words.map((w) => (w ? w.ex + w.exja + w.en : "")).join("");
  await loadSheetFonts(text);
  // 見出しの下の1行に収まるように切る
  const sub = subtitle.length > 60 ? `${subtitle.slice(0, 59)}…` : subtitle;
  return layoutSheet(
    { paper, word: (n) => vocabWords.get(n), subtitle: sub },
    canvasMeasure(),
  );
}

/** 紙面の見出しの下に出す範囲 */
export const rangeSubtitle = (r: VocabRange) => `No.${r.from}〜${r.to}`;

/**
 * ダウンロードするファイルの名前（例: cocet-quiz-20261202-questions.pdf）。
 * 日本語の名前は、ブラウザによっては "download" に変わってしまうので英字にする
 */
export type SheetFileKind =
  "questions" | "written" | "answers" | "written-answers";
export function sheetFileName(kind: SheetFileKind, now = new Date()): string {
  const d = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  return `cocet-quiz-${d}-${kind}.pdf`;
}
