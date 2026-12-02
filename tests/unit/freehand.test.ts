import { describe, expect, it } from "vitest";
import { cropOps } from "../../src/handwriting/crop";
import { penOutline } from "../../src/handwriting/renderer";
import {
  compactOps,
  sanitizeOps,
  type StrokeOp,
} from "../../src/handwriting/strokes";

const line = (pressure?: number[]): StrokeOp => ({
  type: "pen",
  width: 0.02,
  points: Array.from({ length: 12 }, (_, i) => ({
    x: 0.1 + i * 0.05,
    y: 0.5,
    ...(pressure ? { p: pressure[i % pressure.length]! } : {}),
  })),
});

/** 輪郭の縦の幅（横線なので y の幅が太さ） */
const thickness = (o: number[][]) => {
  const ys = o.map((p) => p[1]!);
  return Math.max(...ys) - Math.min(...ys);
};

describe("手書きの線（perfect-freehand）", () => {
  it("線の輪郭を作り、太さは設定の太さに近い", () => {
    const o = penOutline(line());
    expect(o.length).toBeGreaterThan(4);
    const t = thickness(o);
    expect(t).toBeGreaterThan(0.01);
    expect(t).toBeLessThan(0.04);
  });

  it("筆圧が強いほど太い", () => {
    expect(thickness(penOutline(line([0.9])))).toBeGreaterThan(
      thickness(penOutline(line([0.2]))),
    );
  });

  it("1点だけでも点として描ける", () => {
    const o = penOutline({
      type: "pen",
      width: 0.02,
      points: [{ x: 0.5, y: 0.5 }],
    });
    expect(o.length).toBeGreaterThan(2);
  });

  it("筆圧を保存・読み込み・切り出しで残す（前の記録は筆圧なし）", () => {
    const op = line([0.456]);
    const c = compactOps([op])[0] as StrokeOp;
    expect(c.points[0]).toEqual({ x: 0.1, y: 0.5, p: 0.46 });
    const s = sanitizeOps([
      {
        type: "pen",
        width: 0.02,
        points: [
          { x: 0.1, y: 0.1, p: 0.3 },
          { x: 0.2, y: 0.2 },
          { x: 0.3, y: 0.3, p: 7 },
        ],
      },
    ])[0] as StrokeOp;
    expect(s.points).toEqual([
      { x: 0.1, y: 0.1, p: 0.3 },
      { x: 0.2, y: 0.2 },
      { x: 0.3, y: 0.3 },
    ]);
    const cropped = cropOps([op], { x: 0, y: 0, w: 1, h: 1 })[0] as StrokeOp;
    expect(cropped.points[0]?.p).toBe(0.456);
  });
});
