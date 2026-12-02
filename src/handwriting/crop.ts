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
