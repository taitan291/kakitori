import { expect, it } from "vitest";
import { stripComments } from "../../scripts/lib/strip-comments";
import {
  formatUnicodeRange,
  inRanges,
  parseUnicodeRange,
} from "../../scripts/lib/unicode-range";

it("コメントを除き、画面に出る文言を残す", () => {
  const out = stripComments(
    [
      "<!-- 説明 -->",
      "<p>漢字</p>",
      "/** 注釈",
      " * 続き */",
      'const a = "英単語"; // 後ろの注',
      'const url = "https://example.com/残る";',
    ].join("\n"),
  );
  for (const kept of ["漢字", "英単語", "残る"]) expect(out).toContain(kept);
  for (const gone of ["説明", "注釈", "続き", "後ろの注"])
    expect(out).not.toContain(gone);
});

it("unicode-range は、書いたものを読むと同じ文字になる", () => {
  const codes = [0x20, 0x21, 0x7e, 0x3042, 0x20bb7];
  const ranges = parseUnicodeRange(formatUnicodeRange(codes));
  expect(codes.every((c) => inRanges(c, ranges))).toBe(true);
  expect(inRanges(0x22, ranges)).toBe(false);
  expect(parseUnicodeRange("U+4??")).toEqual([[0x400, 0x4ff]]);
});
