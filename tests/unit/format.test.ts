import { describe, expect, it } from "vitest";
import { formatRate, formatRemaining } from "../../src/domain/format";

describe("表示の形", () => {
  it("正答率は四捨五入した %", () => {
    expect(formatRate(0.756)).toBe("76%");
  });

  it("復習リストの内訳は、外れるまであと何回の正解が要るかで表す", () => {
    expect(formatRemaining([2, 0, 1])).toBe(
      "あと3回\u00a02件 ／ あと2回\u00a00件 ／ あと1回\u00a01件",
    );
  });
});
