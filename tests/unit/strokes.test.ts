import { describe, expect, it } from "vitest";
import {
  clearAll,
  compactOps,
  hasInk,
  redoStep,
  sanitizeOps,
  undoStep,
  visibleOps,
  type Op,
  type StrokeOp,
} from "../../src/handwriting/strokes";

const pen = (x = 0.1): StrokeOp => ({
  type: "pen",
  width: 0.02,
  points: [{ x, y: x }],
});

describe("手書きの操作", () => {
  it("全部消すも1つ戻すで元に戻せる", () => {
    const ops: Op[] = clearAll([pen(0.1), pen(0.2)]);
    expect(visibleOps(ops)).toEqual([]);
    expect(hasInk(ops)).toBe(false);
    expect(visibleOps(undoStep(ops, []).ops)).toHaveLength(2);
  });

  it("戻した操作をやり直せる。何もないときは変わらない", () => {
    const a = pen(0.1);
    const b = pen(0.2);
    let h = undoStep([a, b], []);
    expect(h).toEqual({ ops: [a], redo: [b] });
    h = redoStep(h.ops, h.redo);
    expect(h).toEqual({ ops: [a, b], redo: [] });
    expect(redoStep(h.ops, h.redo)).toEqual(h);
    expect(undoStep([], [a])).toEqual({ ops: [], redo: [a] });
  });

  it("保存用に丸め、筆圧を残し、壊れた値を捨てる", () => {
    const points = [{ x: 0.123456, y: 0.98765, p: 0.456 }];
    expect(compactOps([{ type: "pen", width: 0.02, points }])).toEqual([
      { type: "pen", width: 0.02, points: [{ x: 0.1235, y: 0.9877, p: 0.46 }] },
    ]);
    const old = pen(); // 前の記録は筆圧なし
    const pressed: StrokeOp = {
      ...pen(),
      points: [{ x: 0.1, y: 0.1, p: 0.3 }],
    };
    expect(
      sanitizeOps([
        old,
        pressed,
        { type: "clear" },
        { type: "x" },
        null,
        { type: "pen", width: "a", points: [] },
      ]),
    ).toEqual([old, pressed, { type: "clear" }]);
    expect(sanitizeOps("x")).toEqual([]);
  });
});
