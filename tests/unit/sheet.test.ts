import { describe, expect, it } from "vitest";
import { makeImagePdf } from "../../src/domain/pdf";
import { seededRng } from "../../src/domain/random";
import { buildPaper } from "../../src/domain/vocab/paper";
import {
  A4_HEIGHT,
  approxMeasure,
  layoutSheet,
  sanitizeSheet,
  sheetAnswerText,
} from "../../src/domain/vocab/sheet";
import { parseWords, type Word } from "../../src/domain/vocab/words";
import {
  clampRect,
  cropOps,
  gradingRect,
  hasInkInRect,
} from "../../src/handwriting/crop";
import type { Op } from "../../src/handwriting/strokes";
import { normalizePoint } from "../../src/handwriting/strokes";
import { sanitizeVocabDraft } from "../../src/storage/vocab/drafts-repo";
import { loadSampleData } from "./helpers";

const words = parseWords(loadSampleData().vocab).words;
const byN = new Map(words.map((w) => [w.n, w]));
const w = (n: number) => byN.get(n) as Word;

function sheetOf(numbers: number[]) {
  const paper = buildPaper("exam", numbers.map(w), words, words, seededRng(1));
  return {
    paper,
    sheet: layoutSheet(
      { paper, word: (n) => byN.get(n), subtitle: "No.1〜30" },
      approxMeasure,
    ),
  };
}

describe("紙の小テストの紙面", () => {
  it("10問を A4 に収め、問題ごとに答えを書く場所がある", () => {
    const { sheet } = sheetOf([1, 10, 3, 4, 5, 6, 7, 8, 9, 2]);
    expect(sheet.height).toBeCloseTo(A4_HEIGHT);
    expect(sheet.answers).toHaveLength(10);
    for (const r of sheet.answers) {
      expect(r.x).toBeGreaterThan(0);
      expect(r.x + r.w).toBeLessThanOrEqual(1);
      expect(r.y + r.h).toBeLessThan(sheet.height);
    }
    // 上から順に並ぶ
    const ys = sheet.answers.map((r) => r.y);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    const texts = sheet.items.flatMap((it) =>
      it.t === "text" ? [it.text] : [],
    );
    // 見出し・語群・和訳・下線の語
    expect(texts.join("")).toContain("各空所にあてはまる単語");
    expect(texts.join("")).toContain("日本語に合うように");
    expect(texts.join("")).toContain("下線部をそれぞれ日本語に");
    expect(sheet.items.some((it) => it.t === "box" && it.dotted)).toBe(true);
    expect(texts).toContain(`（${w(4).exja}）`);
    expect(
      sheet.items.some(
        (it) => it.t === "text" && it.underline && it.text === "small",
      ),
    ).toBe(true);
  });

  it("A・B の答えの場所は英文の空欄、C は英文の下", () => {
    const { sheet } = sheetOf([1, 10, 3, 4, 5, 6, 7, 8, 9, 2]);
    const a = sheet.answers[0]!;
    const c = sheet.answers[9]!;
    expect(a.w).toBeGreaterThanOrEqual(0.2);
    expect(c.w).toBeCloseTo(0.52);
    // C の場所の下に線がある
    expect(
      sheet.items.some(
        (it) => it.t === "line" && Math.abs(it.y1 - (c.y + c.h)) < 1e-9,
      ),
    ).toBe(true);
  });

  it("答えの文字は A・B が文中の形、C は例文の中の意味", () => {
    expect(sheetAnswerText(w(10), "tfill")).toBe("studied");
    // 13 answer【名】答え【動】答える。和訳は「この質問の答えがわかりますか」なので名詞の「答え」
    expect(sheetAnswerText(w(13), "tmean")).toBe("答え");
  });

  it("保存した紙面を検査する（問題の数が違えば捨てる）", () => {
    const { sheet } = sheetOf([1, 2, 3]);
    const copy = JSON.parse(JSON.stringify(sheet)) as unknown;
    expect(sanitizeSheet(copy, 3)?.answers).toHaveLength(3);
    expect(sanitizeSheet(copy, 4)).toBeNull();
    expect(sanitizeSheet({ height: 1 }, 1)).toBeNull();
  });

  it("途中の保存に紙面と紙面の手書きを入れる", () => {
    const { paper, sheet } = sheetOf([1, 2, 3]);
    const ink: Op[] = [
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
      sheet: JSON.parse(JSON.stringify(sheet)) as unknown,
      pageInk: ink,
    });
    expect(d?.sheet?.answers).toHaveLength(3);
    // y が 1 を超える（紙面の下のほう）点も残る
    expect(d?.pageInk).toEqual(ink);
  });
});

describe("紙面の手書きの切り出し", () => {
  const rect = { x: 0.2, y: 0.5, w: 0.2, h: 0.05 };
  const pen = (pts: [number, number][]): Op => ({
    type: "pen",
    width: 0.004,
    points: pts.map(([x, y]) => ({ x, y })),
  });

  it("四角にかかる線だけを、四角の幅を 1 とする座標にする", () => {
    const ops = [
      pen([
        [0.25, 0.52],
        [0.3, 0.53],
      ]),
      pen([[0.8, 0.9]]),
    ];
    const c = cropOps(ops, rect);
    expect(c).toHaveLength(1);
    const s = c[0]!;
    expect(s.type).toBe("pen");
    if (s.type !== "clear") {
      expect(s.points[0]!.x).toBeCloseTo(0.25);
      expect(s.points[0]!.y).toBeCloseTo(0.1);
      expect(s.width).toBeCloseTo(0.02);
    }
    expect(hasInkInRect(ops, rect)).toBe(true);
    expect(hasInkInRect([pen([[0.8, 0.9]])], rect)).toBe(false);
    // 全部消したあとは書いていない扱い
    expect(hasInkInRect([...ops, { type: "clear" }], rect)).toBe(false);
  });

  it("採点で見せる範囲は余白をつけ、はみ出した字に合わせて広げ、紙面の端で止まる", () => {
    const rect = { x: 0.3, y: 0.5, w: 0.2, h: 0.05 };
    // 何も書いていなければ決まった余白だけ
    const plain = gradingRect(rect, [], 1.414);
    expect(plain.x).toBeCloseTo(0.24);
    expect(plain.y).toBeCloseTo(0.47);
    expect(plain.w).toBeCloseTo(0.32);
    expect(plain.h).toBeCloseTo(0.11);
    // 右にはみ出した字は入るように広げる（上限つき）
    const wide = gradingRect(
      rect,
      [
        {
          type: "pen",
          width: 0.002,
          points: [
            { x: 0.45, y: 0.52 },
            { x: 0.6, y: 0.52 },
          ],
        },
      ],
      1.414,
    );
    expect(wide.x).toBeCloseTo(0.24);
    expect(wide.x + wide.w).toBeCloseTo(0.611);
    const far = gradingRect(
      rect,
      [
        {
          type: "pen",
          width: 0.002,
          points: [
            { x: 0.45, y: 0.52 },
            { x: 0.95, y: 0.9 },
          ],
        },
      ],
      1.414,
    );
    expect(far.x + far.w).toBeCloseTo(0.66);
    expect(far.y + far.h).toBeCloseTo(0.61);
    // 答えの場所にかからない線では広げない
    const other = gradingRect(
      rect,
      [
        {
          type: "pen",
          width: 0.002,
          points: [{ x: 0.9, y: 0.52 }],
        },
      ],
      1.414,
    );
    expect(other).toEqual(plain);
    // 紙面の端は越えない
    const edge = gradingRect({ x: 0.02, y: 0.01, w: 0.97, h: 0.05 }, [], 1.414);
    expect(edge.x).toBe(0);
    expect(edge.y).toBe(0);
    expect(edge.x + edge.w).toBeCloseTo(1);
    expect(clampRect({ x: 0.5, y: 1.4, w: 0.2, h: 0.1 }, 1.414).h).toBeCloseTo(
      0.014,
    );
  });

  it("紙面の座標は y が 1 を超えてもよい（高さまで）", () => {
    expect(normalizePoint(50, 140, 100, 1.414)).toEqual({ x: 0.5, y: 1.4 });
    expect(normalizePoint(50, 200, 100, 1.414)).toEqual({ x: 0.5, y: 1.414 });
  });
});

describe("PDF", () => {
  it("JPEG を貼った A4 の PDF を作る", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const pdf = makeImagePdf([{ jpeg, width: 1654, height: 2339 }]);
    const text = new TextDecoder("latin1").decode(pdf);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toMatch(/\/MediaBox \[0 0 595.28 841.8\d\]/);
    expect(text).toContain("/Filter /DCTDecode");
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    // xref の位置が正しい
    const start = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(start, start + 4)).toBe("xref");
    // 各オブジェクトの位置も正しい
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) =>
      Number(m[1]),
    );
    expect(offsets).toHaveLength(5);
    offsets.forEach((off, i) =>
      expect(text.slice(off).startsWith(`${i + 1} 0 obj`)).toBe(true),
    );
  });
});
