import { visibleOps, type Op, type StrokeOp } from "./strokes";

/** 紙面の上の四角（座標は紙の幅を 1 とする割合） */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 線が四角（まわりに margin の余白をつけたもの）にかかっているか */
export function touchesRect(op: StrokeOp, r: Rect, margin = 0): boolean {
  const pad = margin + op.width / 2;
  return op.points.some(
    (p) =>
      p.x >= r.x - pad &&
      p.x <= r.x + r.w + pad &&
      p.y >= r.y - pad &&
      p.y <= r.y + r.h + pad,
  );
}

/**
 * 紙面全体の手書きから、四角にかかる線だけを取り出し、四角の幅を 1 とする座標に直す
 * （採点画面で、その問題の答えだけを InkView に出すため）。消しゴムの線も残す。
 */
export function cropOps(ops: readonly Op[], r: Rect, margin = 0): Op[] {
  const w = r.w || 1;
  return visibleOps(ops)
    .filter((o) => touchesRect(o, r, margin))
    .map((o) => ({
      ...o,
      width: o.width / w,
      points: o.points.map((p) => ({
        ...p,
        x: (p.x - r.x) / w,
        y: (p.y - r.y) / w,
      })),
    }));
}

/** 四角の中に、ペンの線が見えているか（未記入の判定） */
export function hasInkInRect(ops: readonly Op[], r: Rect): boolean {
  return visibleOps(ops).some((o) => o.type === "pen" && touchesRect(o, r));
}

/** 四角をまわりに広げる（採点画面で少し余白をつけて見せる） */
export function expandRect(r: Rect, dx: number, dy = dx): Rect {
  return { x: r.x - dx, y: r.y - dy, w: r.w + dx * 2, h: r.h + dy * 2 };
}

/** 四角を紙面（幅 1・高さ height）の中に収める */
export function clampRect(r: Rect, height: number): Rect {
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  return {
    x,
    y,
    w: Math.max(0, Math.min(1, r.x + r.w) - x),
    h: Math.max(0, Math.min(height, r.y + r.h) - y),
  };
}

/** 採点画面で答えのまわりにつける余白（紙の幅を 1 とする割合） */
export const GRADE_PAD = { x: 0.06, y: 0.03 };
/** 答えからはみ出した字に合わせて広げるときの上限 */
export const GRADE_PAD_MAX = { x: 0.16, y: 0.06 };

/**
 * 採点画面で見せる紙面の範囲（仕様書 13.4.1）。答えの場所に余白をつけ、
 * そこにかかるペンの線がはみ出していれば、上限まで広げてその字が入るようにする。
 * 紙面の端は越えない。
 */
export function gradingRect(r: Rect, ops: readonly Op[], height: number): Rect {
  const base = expandRect(r, GRADE_PAD.x, GRADE_PAD.y);
  const max = expandRect(r, GRADE_PAD_MAX.x, GRADE_PAD_MAX.y);
  let x0 = base.x;
  let y0 = base.y;
  let x1 = base.x + base.w;
  let y1 = base.y + base.h;
  for (const o of visibleOps(ops)) {
    if (o.type !== "pen" || !touchesRect(o, r)) continue;
    const pad = o.width / 2 + 0.01;
    for (const p of o.points) {
      x0 = Math.min(x0, p.x - pad);
      y0 = Math.min(y0, p.y - pad);
      x1 = Math.max(x1, p.x + pad);
      y1 = Math.max(y1, p.y + pad);
    }
  }
  x0 = Math.max(x0, max.x);
  y0 = Math.max(y0, max.y);
  x1 = Math.min(x1, max.x + max.w);
  y1 = Math.min(y1, max.y + max.h);
  return clampRect({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, height);
}
