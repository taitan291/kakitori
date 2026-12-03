import { getStroke } from "perfect-freehand";
import { visibleOps, type Op, type Point, type StrokeOp } from "./strokes";

export const INK_COLOR = "#111111";

/**
 * canvas の画素数を、表示の大きさ（CSS px）と画素密度に合わせる。
 * size は幅、aspect は高さ ÷ 幅（漢字は正方形で 1、英単語は横長）。座標は幅を 1 とする割合
 */
export function setupCanvas(
  canvas: HTMLCanvasElement,
  size: number,
  dpr: number,
  aspect = 1,
): CanvasRenderingContext2D {
  const px = Math.max(1, Math.round(size * dpr));
  const py = Math.max(1, Math.round(size * aspect * dpr));
  if (canvas.width !== px) canvas.width = px;
  if (canvas.height !== py) canvas.height = py;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d が使えません");
  ctx.setTransform(px, 0, 0, px, 0, 0); // 以降は 0〜1 の座標で描く
  return ctx;
}

function applyStyle(ctx: CanvasRenderingContext2D, op: StrokeOp) {
  ctx.globalCompositeOperation =
    op.type === "eraser" ? "destination-out" : "source-over";
  ctx.strokeStyle = INK_COLOR;
  ctx.fillStyle = INK_COLOR;
  ctx.lineWidth = op.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}

/**
 * ペンの線の輪郭（perfect-freehand）。筆圧があればそれで、なければ速さで太さが変わる。
 * complete が false のときは書いている途中（線の終わりを細くしない）
 */
const K = 1000;

export function penOutline(op: StrokeOp, complete = true): number[][] {
  const pts = op.points;
  const pressured = pts.some((p) => p.p !== undefined);
  let last = 0.5;
  // perfect-freehand は画面の px を前提にした決まった値（1px など）を中で使うので、
  // 幅 1 の座標を K 倍して計算し、あとで戻す
  const input = pts.map((p) => {
    if (p.p !== undefined) last = p.p;
    return [p.x * K, p.y * K, last];
  });
  return getStroke(input, {
    size: op.width * K * 1.15,
    thinning: pressured ? 0.6 : 0.35,
    smoothing: 0.5,
    streamline: 0.35,
    simulatePressure: !pressured,
    last: complete,
  }).map(([x, y]) => [x! / K, y! / K]);
}

/** 輪郭の点を、中点を結ぶ二次曲線でなめらかにして塗る */
function fillOutline(ctx: CanvasRenderingContext2D, outline: number[][]) {
  const n = outline.length;
  const first = outline[0];
  if (!first || n < 3) return;
  ctx.beginPath();
  ctx.moveTo(first[0]!, first[1]!);
  for (let i = 0; i < n; i++) {
    const a = outline[i]!;
    const b = outline[(i + 1) % n]!;
    ctx.quadraticCurveTo(
      a[0]!,
      a[1]!,
      (a[0]! + b[0]!) / 2,
      (a[1]! + b[1]!) / 2,
    );
  }
  ctx.closePath();
  ctx.fill();
}

/** 消しゴムの線（太さは一定）。中点を結ぶ二次曲線でなめらかにする */
function drawUniform(ctx: CanvasRenderingContext2D, op: StrokeOp) {
  const pts = op.points;
  const first = pts[0];
  if (!first) return;
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(first.x, first.y, op.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i] as Point;
    const n = pts[i + 1] as Point;
    ctx.quadraticCurveTo(p.x, p.y, (p.x + n.x) / 2, (p.y + n.y) / 2);
  }
  const last = pts[pts.length - 1] as Point;
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

/** 1本の線を描く。ペンは筆の太さが変わる線、消しゴムは一定の太さ */
export function drawStroke(
  ctx: CanvasRenderingContext2D,
  op: StrokeOp,
  complete = true,
) {
  if (!op.points.length) return;
  applyStyle(ctx, op);
  if (op.type === "eraser") drawUniform(ctx, op);
  else fillOutline(ctx, penOutline(op, complete));
}

/** 書いている途中の線の、新しく増えた区間だけを描く（消しゴム用。全体を描き直さないので速い） */
export function drawSegment(
  ctx: CanvasRenderingContext2D,
  op: StrokeOp,
  from: number,
) {
  const pts = op.points;
  applyStyle(ctx, op);
  ctx.beginPath();
  const start = pts[Math.max(0, from - 1)];
  if (!start) return;
  ctx.moveTo(start.x, start.y);
  for (let i = Math.max(1, from); i < pts.length; i++) {
    const p = pts[i] as Point;
    ctx.lineTo(p.x, p.y);
  }
  if (pts.length === 1) {
    ctx.arc(start.x, start.y, op.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else ctx.stroke();
}

/** 操作の列を全部描き直す */
export function renderOps(ctx: CanvasRenderingContext2D, ops: readonly Op[]) {
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  for (const op of visibleOps(ops)) drawStroke(ctx, op);
  ctx.globalCompositeOperation = "source-over";
}

/**
 * 書いている途中のペンの線を描く。perfect-freehand の線は点が増えると形が少し変わるので、
 * 書き始めの画面を取っておき、線のまわりだけ元に戻してから線全体を描き直す。
 * 消しゴムは新しい区間だけを描く（drawSegment）。
 */
export function createLiveStroke(
  getCtx: () => CanvasRenderingContext2D | null,
) {
  let snap: HTMLCanvasElement | null = null;
  let prev: [number, number, number, number] | null = null;

  /** 線の点を囲む四角（canvas の画素） */
  const boxOf = (ctx: CanvasRenderingContext2D, op: StrokeOp) => {
    const k = ctx.canvas.width;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of op.points) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    const pad = op.width * 1.5 + 2 / k;
    const bx = Math.max(0, Math.floor((x0 - pad) * k));
    const by = Math.max(0, Math.floor((y0 - pad) * k));
    return [
      bx,
      by,
      Math.min(ctx.canvas.width, Math.ceil((x1 + pad) * k)) - bx,
      Math.min(ctx.canvas.height, Math.ceil((y1 + pad) * k)) - by,
    ] as [number, number, number, number];
  };

  return {
    draw(op: StrokeOp, from: number) {
      const ctx = getCtx();
      if (!ctx) return;
      if (op.type === "eraser") {
        drawSegment(ctx, op, from);
        return;
      }
      const c = ctx.canvas;
      if (from === 0 || !snap) {
        snap ??= document.createElement("canvas");
        if (snap.width !== c.width) snap.width = c.width;
        if (snap.height !== c.height) snap.height = c.height;
        const sctx = snap.getContext("2d");
        if (!sctx) return;
        sctx.clearRect(0, 0, snap.width, snap.height);
        sctx.drawImage(c, 0, 0);
        prev = null;
      }
      const box = boxOf(ctx, op);
      const u: [number, number, number, number] = prev
        ? [
            Math.min(prev[0], box[0]),
            Math.min(prev[1], box[1]),
            Math.max(prev[0] + prev[2], box[0] + box[2]) -
              Math.min(prev[0], box[0]),
            Math.max(prev[1] + prev[3], box[1] + box[3]) -
              Math.min(prev[1], box[1]),
          ]
        : box;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      if (u[2] > 0 && u[3] > 0) {
        ctx.clearRect(...u);
        ctx.drawImage(snap, ...u, ...u);
      }
      ctx.restore();
      drawStroke(ctx, op, false);
      ctx.globalCompositeOperation = "source-over";
      prev = box;
    },
    /** 書き終えた・取り消した。次の線では画面を取り直す */
    reset() {
      prev = null;
    },
  };
}
