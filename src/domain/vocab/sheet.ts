import { isObj } from "../guards";
import type { TestKind } from "./modes";
import { contextLabel } from "./meaning";
import { expectedAnswer, type VocabPaper } from "./paper";
import { sentenceParts, type Word } from "./words";

/**
 * 紙の小テストの紙面（仕様書 13.4.1）。いつもの COCET の小テストと同じ並び
 * （A 語群から選んで記入、B 日本語に合うように記入、C 下線部を日本語に）。
 *
 * 座標は紙の幅を 1 とする割合（A4 縦なら高さは約 1.414）。手書きの座標と同じ単位なので、
 * 画面（SVG）・PDF（canvas）・手書きの切り出しで同じ値をそのまま使える。
 * 文字の位置は作ったときに決めて保存する（端末やフォントの読み込みで位置がずれないように）。
 */

export const SHEET_FONT =
  '"Noto Sans JP Variable", "Hiragino Sans", "Noto Sans JP", sans-serif';

/** A4 縦の高さ（幅 = 1） */
export const A4_HEIGHT = 297 / 210;

export interface SheetText {
  t: "text";
  x: number;
  /** 文字の基準線（ベースライン） */
  y: number;
  text: string;
  size: number;
  bold?: boolean;
  underline?: boolean;
  /** 右寄せ（x は右端） */
  right?: boolean;
  gray?: boolean;
}

export interface SheetBox {
  t: "box";
  x: number;
  y: number;
  w: number;
  h: number;
  dotted?: boolean;
}

export interface SheetLine {
  t: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  gray?: boolean;
}

export type SheetItem = SheetText | SheetBox | SheetLine;

export interface SheetRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SheetLayout {
  /** 高さ（幅 = 1）。ふつうは A4 */
  height: number;
  items: SheetItem[];
  /** 各問題の答えを書く場所（問題の順） */
  answers: SheetRect[];
}

/** 文字の幅を測る（ブラウザは canvas の measureText、テストは近似） */
export type Measure = (text: string, size: number, bold: boolean) => number;

export interface SheetInput {
  paper: VocabPaper;
  word: (n: number) => Word | undefined;
  /** 見出しの下に出す範囲など（例: "No.351〜375"） */
  subtitle: string;
}

export const circled = (i: number) =>
  i < 20 ? String.fromCharCode(0x2460 + i) : `(${i + 1})`;

const HEADINGS: Record<TestKind, string> = {
  tchoose:
    "各空所にあてはまる単語をあとのリストから一つずつ選び、(　　)に書き入れなさい。ただし、必要があれば適切な形にかえなさい。",
  tfill: "日本語に合うように、(　　)に単語を書き入れなさい。",
  tmean: "下線部をそれぞれ日本語にしなさい。",
};

/**
 * 紙面を作る。収まらないときは文字と間隔を少しずつ小さくし、それでも収まらなければ縦に伸ばす。
 */
export function layoutSheet(input: SheetInput, measure: Measure): SheetLayout {
  let scale = 1;
  let out = build(input, measure, scale);
  for (let i = 0; i < 6 && out.bottom > A4_HEIGHT; i++) {
    scale *= 0.92;
    out = build(input, measure, scale);
  }
  return {
    height: Math.max(A4_HEIGHT, out.bottom),
    items: out.items,
    answers: out.answers,
  };
}

function build(input: SheetInput, measure: Measure, s: number) {
  const items: SheetItem[] = [];
  const answers: SheetRect[] = [];
  const M = 0.08;
  const right = 1 - M;
  const fs = 0.021 * s;
  const small = 0.017 * s;
  const qLine = 0.064 * s;
  const numW = 0.045;
  let y = 0.07;

  // 見出しと得点の欄
  items.push({
    t: "text",
    x: M,
    y: y + 0.03,
    text: "COCET 小テスト",
    size: 0.032,
    bold: true,
  });
  if (input.subtitle)
    items.push({
      t: "text",
      x: M,
      y: y + 0.062,
      text: input.subtitle,
      size: small,
      gray: true,
    });
  items.push({ t: "box", x: right - 0.17, y: y, w: 0.17, h: 0.07 });
  items.push({
    t: "text",
    x: right - 0.012,
    y: y + 0.055,
    text: `/ ${input.paper.numbers.length}`,
    size: fs,
    right: true,
  });
  y += 0.1;

  const wrapJa = (
    text: string,
    size: number,
    x: number,
    maxW: number,
    bold = false,
  ) => {
    const lines: string[] = [];
    let line = "";
    for (const ch of text) {
      if (line && measure(line + ch, size, bold) > maxW) {
        lines.push(line);
        line = ch;
      } else line += ch;
    }
    if (line) lines.push(line);
    for (const l of lines) {
      y += size * 1.55;
      items.push({ t: "text", x, y, text: l, size, bold });
    }
  };

  const sections: { kind: TestKind; idx: number[] }[] = [];
  input.paper.kinds.forEach((k, i) => {
    const last = sections[sections.length - 1];
    if (last && last.kind === k) last.idx.push(i);
    else sections.push({ kind: k, idx: [i] });
  });
  const letters = "ABCDEFGHIJ";

  sections.forEach((sec, si) => {
    y += 0.012 * s;
    const label = `${letters[si] ?? ""}. `;
    const lw = measure(label, fs, true);
    items.push({
      t: "text",
      x: M,
      y: y + fs * 1.55,
      text: label,
      size: fs,
      bold: true,
    });
    wrapJa(HEADINGS[sec.kind], fs, M + lw, right - M - lw);
    y += 0.008 * s;

    for (const i of sec.idx) {
      const w = input.word(input.paper.numbers[i]!);
      const kind = sec.kind;
      const x0 = M + numW;
      if (!w) {
        answers[i] = { x: x0, y, w: 0.4, h: qLine };
        y += qLine;
        continue;
      }
      items.push({
        t: "text",
        x: M + 0.005,
        y: y + qLine * 0.7,
        text: circled(i),
        size: fs,
      });
      // 英文を単語に分けて折り返す（空欄・下線の語は1つのかたまり）
      type Tok = { text: string; w: number; blank?: boolean; mark?: boolean };
      const toks: Tok[] = [];
      for (const p of sentenceParts(w)) {
        if (p.target) {
          if (kind === "tmean")
            toks.push({
              text: p.text,
              w: measure(p.text, fs, true),
              mark: true,
            });
          else {
            const bw = Math.max(
              0.2,
              measure(expectedAnswer(w, kind), fs, false) * 1.9 + 0.04,
            );
            toks.push({ text: "", w: bw, blank: true });
          }
        } else {
          for (const piece of p.text.split(/(\s+)/)) {
            if (!piece) continue;
            if (/^\s+$/.test(piece))
              toks.push({ text: " ", w: measure(" ", fs, false) });
            else toks.push({ text: piece, w: measure(piece, fs, false) });
          }
        }
      }
      let x = x0;
      let lineTop = y;
      const space = measure(" ", fs, false);
      const flushLine = () => {
        y = lineTop + qLine;
      };
      for (const tok of toks) {
        if (tok.text === " ") {
          if (x > x0) x += space;
          continue;
        }
        // 空欄の前後は少しあける
        const pad = tok.blank ? space * 0.5 : 0;
        if (x > x0 && x + pad + tok.w > right) {
          flushLine();
          lineTop = y;
          x = x0;
        }
        x += pad;
        const base = lineTop + qLine * 0.7;
        if (tok.blank) {
          items.push({ t: "text", x, y: base, text: "(", size: fs });
          items.push({
            t: "text",
            x: x + tok.w,
            y: base,
            text: ")",
            size: fs,
            right: true,
          });
          answers[i] = {
            x,
            y: lineTop + qLine * 0.06,
            w: tok.w,
            h: qLine * 0.88,
          };
        } else {
          items.push({
            t: "text",
            x,
            y: base,
            text: tok.text,
            size: fs,
            bold: tok.mark,
            underline: tok.mark,
          });
        }
        x += tok.w + pad;
      }
      flushLine();
      if (kind === "tfill") {
        items.push({
          t: "text",
          x: x0 + 0.01,
          y: y + small * 0.6,
          text: `（${w.exja}）`,
          size: small,
          gray: true,
        });
        y += small * 1.6;
      }
      if (kind === "tmean") {
        const h = 0.058 * s;
        const ax = x0 + 0.06;
        answers[i] = { x: ax, y, w: 0.52, h };
        items.push({
          t: "line",
          x1: ax,
          y1: y + h,
          x2: ax + 0.52,
          y2: y + h,
          gray: true,
        });
        y += h + 0.004;
      }
      // 例文に語が見つからなかったとき（ふつうは出題しない）は、文の下に書く場所を作る
      if (!answers[i]) {
        answers[i] = { x: x0, y, w: 0.4, h: qLine };
        y += qLine;
      }
      y += 0.008 * s;
    }

    // A の語群（点線の枠）
    if (sec.kind === "tchoose") {
      const nums = input.paper.choices[sec.idx[0]!] ?? [];
      const ws = nums.map((n) => input.word(n)?.en ?? "").filter(Boolean);
      if (ws.length) {
        y += 0.006;
        const h = 0.05 * s;
        items.push({
          t: "box",
          x: M + numW,
          y,
          w: right - M - numW,
          h,
          dotted: true,
        });
        const widths = ws.map((t) => measure(t, fs, true));
        const total = widths.reduce((a, b) => a + b, 0);
        const inner = right - M - numW - 0.06;
        const gap = Math.min(
          0.06,
          Math.max(0.02, (inner - total) / Math.max(1, ws.length - 1)),
        );
        let x = M + numW + 0.03;
        ws.forEach((t, k) => {
          items.push({
            t: "text",
            x,
            y: y + h * 0.66,
            text: t,
            size: fs,
            bold: true,
          });
          x += widths[k]! + gap;
        });
        y += h + 0.01;
      }
    }
  });

  return { items, answers, bottom: y + 0.06 };
}

/** 採点や解答の紙面に出す答え（A・B は文中の形、C は例文の中の意味。分からなければ品詞を除いた訳） */
export function sheetAnswerText(w: Word, kind: TestKind): string {
  if (kind !== "tmean") return expectedAnswer(w, kind);
  const ctx = contextLabel(w, " / ");
  if (ctx) return ctx;
  return w.ja
    .replace(/【[^】]*】/g, " ")
    .trim()
    .replace(/\s+/g, " / ");
}

/** 文字の幅の近似（テスト用と、canvas が使えないとき） */
export const approxMeasure: Measure = (text, size, bold) => {
  let w = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    w +=
      c > 0x2e80
        ? 1
        : /[A-Z]/.test(ch)
          ? 0.66
          : /[ilj.,'!|]/.test(ch)
            ? 0.3
            : 0.54;
  }
  return w * size * (bold ? 1.05 : 1);
};

const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const isRect = (v: unknown): v is SheetRect =>
  isObj(v) &&
  isNum(v.x) &&
  isNum(v.y) &&
  isNum(v.w) &&
  isNum(v.h) &&
  v.w > 0 &&
  v.h > 0;

/** 保存した紙面を検査する。問題の数と答えの場所の数が合わなければ null */
export function sanitizeSheet(v: unknown, count: number): SheetLayout | null {
  if (
    !isObj(v) ||
    !isNum(v.height) ||
    !Array.isArray(v.items) ||
    !Array.isArray(v.answers)
  )
    return null;
  if (v.answers.length !== count || !v.answers.every(isRect)) return null;
  const items = (v.items as unknown[]).filter(
    (it): it is SheetItem =>
      isObj(it) &&
      ((it.t === "text" &&
        isNum(it.x) &&
        isNum(it.y) &&
        typeof it.text === "string" &&
        isNum(it.size)) ||
        (it.t === "box" &&
          isNum(it.x) &&
          isNum(it.y) &&
          isNum(it.w) &&
          isNum(it.h)) ||
        (it.t === "line" &&
          isNum(it.x1) &&
          isNum(it.y1) &&
          isNum(it.x2) &&
          isNum(it.y2))),
  );
  return { height: v.height, items, answers: v.answers };
}
