import { describe, expect, it } from "vitest";
import {
  formatBlanks,
  formatRate,
  formatRemaining,
} from "../../src/domain/format";

describe("表示の形", () => {
  it("正答率は四捨五入した %", () => {
    expect(formatRate(0.756)).toBe("76%");
  });

  it("復習リストの内訳は、外れるまであと何回の正解が要るかで表す", () => {
    expect(formatRemaining([2, 0, 1])).toBe(
      "あと3回\u00a02件 ／ あと1回\u00a01件",
    );
  });

  it("未記入の問題は5つまで並べ、多ければ初めの3つと数だけにする", () => {
    expect(formatBlanks([0, 2], 4)).toBe("1問目、3問目が未記入です。");
    expect(formatBlanks([1, 2, 3, 4, 5, 6], 10)).toBe(
      "2問目、3問目、4問目など、6問が未記入です。",
    );
    expect(formatBlanks([0, 1, 2], 3)).toBe("まだ1問も書いていません。");
    expect(formatBlanks([0], 1)).toBe("1問目が未記入です。");
  });
});
