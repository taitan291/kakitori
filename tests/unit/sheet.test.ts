import { expect, it } from "vitest";
import { makeImagePdf } from "../../src/domain/pdf";
import { seededRng } from "../../src/domain/random";
import { buildPaper } from "../../src/domain/vocab/paper";
import {
  A4_HEIGHT,
  approxMeasure,
  layoutSheet,
  sanitizeSheet,
} from "../../src/domain/vocab/sheet";
import { parseWords } from "../../src/domain/vocab/words";
import { cropOps, hasInkInRect } from "../../src/handwriting/crop";
import type { Op } from "../../src/handwriting/strokes";
import { sanitizeVocabDraft } from "../../src/storage/vocab/draft";
import { loadSampleData } from "./helpers";

const words = parseWords(loadSampleData().vocab).words;

function sheetOf(count: number) {
  const paper = buildPaper(
    "exam",
    words.slice(0, count),
    words,
    words,
    seededRng(1),
  );
  const word = (n: number) => words.find((w) => w.n === n);
  const sheet = layoutSheet({ paper, word, subtitle: "" }, approxMeasure);
  return { paper, sheet };
}

it("紙面は10問を A4 に収め、答えを書く場所が上から順に並ぶ", () => {
  const { sheet } = sheetOf(10);
  expect(sheet.height).toBeCloseTo(A4_HEIGHT);
  expect(sheet.answers).toHaveLength(10);
  let y = 0;
  for (const r of sheet.answers) {
    expect(r.x).toBeGreaterThan(0);
    expect(r.x + r.w).toBeLessThanOrEqual(1);
    expect(r.y).toBeGreaterThanOrEqual(y);
    expect(r.y + r.h).toBeLessThan(sheet.height);
    y = r.y;
  }
});

it("途中の保存に紙面と紙面の手書きを入れる。問題の数が違う紙面は捨てる", () => {
  const { paper, sheet } = sheetOf(3);
  const saved = JSON.parse(JSON.stringify(sheet)) as unknown;
  // y が 1 を超える（紙面の下のほう）点も残る
  const pageInk: Op[] = [
    { type: "pen", width: 0.003, points: [{ x: 0.5, y: 1.2 }] },
  ];
  const d = sanitizeVocabDraft({
    quiz: {
      sessionId: "q",
      mode: "normal",
      startedAt: "x",
      questionIds: paper.numbers.map(String),
      index: 0,
      phase: "answering",
      grades: [],
    },
    inks: [],
    range: { from: 1, to: 30 },
    paperMode: "exam",
    kinds: paper.kinds,
    choices: paper.choices,
    sheet: saved,
    pageInk,
  });
  expect(d?.sheet?.answers).toHaveLength(3);
  expect(d?.pageInk).toEqual(pageInk);
  expect(sanitizeSheet(saved, 4)).toBeNull();
});

it("紙面の手書きから、答えの場所にかかる線だけを切り出す", () => {
  const rect = { x: 0.2, y: 0.5, w: 0.2, h: 0.05 };
  const pen = (x: number, y: number): Op => ({
    type: "pen",
    width: 0.004,
    points: [{ x, y }],
  });
  const ops = [pen(0.25, 0.52), pen(0.8, 0.9)];
  const cropped = cropOps(ops, rect);
  expect(cropped).toHaveLength(1);
  // 四角の幅を 1 とする座標になる
  const s = cropped[0]!;
  if (s.type === "clear") throw new Error("線ではない");
  expect(s.points[0]!.x).toBeCloseTo(0.25);
  expect(s.points[0]!.y).toBeCloseTo(0.1);
  expect(s.width).toBeCloseTo(0.02);

  expect(hasInkInRect(ops, rect)).toBe(true);
  expect(hasInkInRect([pen(0.8, 0.9)], rect)).toBe(false);
  expect(hasInkInRect([...ops, { type: "clear" }], rect)).toBe(false);
});

it("PDF の中の位置の表（xref）が正しい", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const text = new TextDecoder("latin1").decode(
    makeImagePdf([{ jpeg, width: 1654, height: 2339 }]),
  );
  const start = Number(/startxref\n(\d+)/.exec(text)?.[1]);
  expect(text.slice(start, start + 4)).toBe("xref");
  const offsets = [...text.matchAll(/^(\d{10}) 00000 n $/gm)];
  expect(offsets).toHaveLength(5);
  offsets.forEach((m, i) =>
    expect(text.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)).toBe(true),
  );
});
