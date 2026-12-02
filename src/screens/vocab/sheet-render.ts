import { makeImagePdf } from "../../domain/pdf";
import {
  SHEET_FONT,
  approxMeasure,
  type Measure,
  type SheetLayout,
  type SheetRect,
} from "../../domain/vocab/sheet";
import { renderOps, setupCanvas } from "../../handwriting/renderer";
import type { Op } from "../../handwriting/strokes";

/** 紙の小テストを描く（仕様書 13.4.1）。PDF の画像を作るのに使う。画面は SheetPaper.svelte（SVG） */

export const ANSWER_COLOR = "#dc2626";
const INK = "#1c1917";
const GRAY = "#57534e";

export const fontOf = (size: number, bold = false) =>
  `${bold ? 700 : 400} ${size}px ${SHEET_FONT}`;

/** canvas の measureText で文字の幅を測る。canvas が使えなければ近似 */
export function canvasMeasure(): Measure {
  const ctx =
    typeof document !== "undefined"
      ? document.createElement("canvas").getContext("2d")
      : null;
  if (!ctx) return approxMeasure;
  // 小さい値では丸めの誤差が大きいので、100 倍の大きさで測る
  return (text, size, bold) => {
    ctx.font = fontOf(size * 100, bold);
    return ctx.measureText(text).width / 100;
  };
}

/** 紙面で使う文字のフォント（同梱の Noto Sans JP は文字の範囲ごとに分かれている）を読み込む */
export async function loadSheetFonts(text: string): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(fontOf(16), text),
      document.fonts.load(fontOf(16, true), text),
    ]);
  } catch {
    // 読み込めなくても、代わりのフォントで描ける
  }
}

/** 答えの文字の大きさ（四角に収まるように小さくする） */
export function fitAnswer(
  text: string,
  r: SheetRect,
  measure: Measure,
): number {
  let size = Math.min(0.024, r.h * 0.55);
  const w = measure(text, size, true);
  if (w > r.w * 0.94) size *= (r.w * 0.94) / w;
  return size;
}

export interface DrawOptions {
  /** 赤で書く答え（問題の順） */
  answers?: readonly string[];
}

/** 紙面を描く。px は紙の幅の画素数 */
export function drawSheet(
  ctx: CanvasRenderingContext2D,
  layout: SheetLayout,
  px: number,
  o: DrawOptions = {},
) {
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, px, layout.height * px);
  ctx.textBaseline = "alphabetic";
  for (const it of layout.items) {
    if (it.t === "text") {
      ctx.font = fontOf(it.size * px, it.bold);
      ctx.fillStyle = it.gray ? GRAY : INK;
      ctx.textAlign = it.right ? "right" : "left";
      ctx.fillText(it.text, it.x * px, it.y * px);
      if (it.underline) {
        const w = ctx.measureText(it.text).width;
        const x = it.right ? it.x * px - w : it.x * px;
        ctx.fillRect(x, (it.y + it.size * 0.16) * px, w, it.size * 0.08 * px);
      }
    } else if (it.t === "box") {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1, px * 0.0012);
      ctx.setLineDash(it.dotted ? [px * 0.002, px * 0.003] : []);
      ctx.strokeRect(it.x * px, it.y * px, it.w * px, it.h * px);
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = it.gray ? "#a8a29e" : INK;
      ctx.lineWidth = Math.max(1, px * 0.001);
      ctx.beginPath();
      ctx.moveTo(it.x1 * px, it.y1 * px);
      ctx.lineTo(it.x2 * px, it.y2 * px);
      ctx.stroke();
    }
  }
  if (o.answers) {
    const measure = canvasMeasure();
    ctx.fillStyle = ANSWER_COLOR;
    ctx.textAlign = "center";
    layout.answers.forEach((r, i) => {
      const text = o.answers?.[i];
      if (!text) return;
      const size = fitAnswer(text, r, measure);
      ctx.font = fontOf(size * px, true);
      ctx.fillText(
        text,
        (r.x + r.w / 2) * px,
        (r.y + r.h / 2 + size * 0.36) * px,
      );
    });
  }
  ctx.restore();
}

/** PDF の画像の幅（A4 を約 200dpi） */
const PDF_WIDTH_PX = 1654;

export interface PdfOptions extends DrawOptions {
  /** 重ねる手書き（紙面全体の座標） */
  ink?: readonly Op[];
}

async function toJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.9),
  );
  if (!blob) throw new Error("画像を作れませんでした");
  return new Uint8Array(await blob.arrayBuffer());
}

/** 紙面（と手書き・答え）を PDF にする */
export async function sheetPdf(
  layout: SheetLayout,
  o: PdfOptions = {},
): Promise<Uint8Array> {
  const texts = layout.items
    .map((it) => (it.t === "text" ? it.text : ""))
    .concat(o.answers ?? [])
    .join("");
  await loadSheetFonts(texts);
  const px = PDF_WIDTH_PX;
  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = Math.round(layout.height * px);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d が使えません");
  drawSheet(ctx, layout, px, o);
  if (o.ink?.length) {
    // 消しゴムが紙面を消さないように、手書きは別の canvas に描いてから重ねる
    const inkCanvas = document.createElement("canvas");
    renderOps(setupCanvas(inkCanvas, px, 1, layout.height), o.ink);
    ctx.drawImage(inkCanvas, 0, 0);
  }
  const jpeg = await toJpeg(canvas);
  return makeImagePdf([{ jpeg, width: canvas.width, height: canvas.height }]);
}

/** バイト列をファイルとしてダウンロードさせる */
export function downloadBytes(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
