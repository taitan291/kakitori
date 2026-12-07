import { describe, expect, it } from "vitest";
import {
  formatUnicodeRange,
  inRanges,
  parseUnicodeRange,
} from "../../scripts/lib/unicode-range";

describe("unicode-range", () => {
  it("1文字・範囲・ワイルドカードを読む", () => {
    expect(parseUnicodeRange("U+25ee8, U+3041-3096,U+4??")).toEqual([
      [0x25ee8, 0x25ee8],
      [0x3041, 0x3096],
      [0x400, 0x4ff],
    ]);
  });

  it("読めない形はエラーにする", () => {
    expect(() => parseUnicodeRange("3041")).toThrow();
  });

  it("範囲に入っているかを調べる", () => {
    const ranges = parseUnicodeRange("U+3041-3096,U+4e00");
    expect(inRanges(0x3042, ranges)).toBe(true);
    expect(inRanges(0x4e00, ranges)).toBe(true);
    expect(inRanges(0x4e01, ranges)).toBe(false);
  });

  it("続いている文字はまとめ、重複は1つにして書く", () => {
    expect(formatUnicodeRange([0x4e00, 0x3043, 0x3042, 0x3044, 0x3042])).toBe(
      "U+3042-3044,U+4e00",
    );
    expect(formatUnicodeRange([])).toBe("");
  });

  it("書いたものを読むと同じ文字になる", () => {
    const codes = [0x20, 0x21, 0x7e, 0x3042, 0x20bb7];
    const ranges = parseUnicodeRange(formatUnicodeRange(codes));
    expect(codes.every((c) => inRanges(c, ranges))).toBe(true);
    expect(inRanges(0x22, ranges)).toBe(false);
  });
});
