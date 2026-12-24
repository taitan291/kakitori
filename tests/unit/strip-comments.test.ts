import { expect, it } from "vitest";
import { stripComments } from "../../scripts/lib/strip-comments";

it("コメントを除き、画面に出る文言を残す", () => {
  const source = [
    "<!-- 説明 -->",
    "<p>漢字</p>",
    "/** 注釈",
    " * 続き */",
    'const a = "英単語"; // 後ろの注',
    'const url = "https://example.com/残る";',
  ].join("\n");
  const out = stripComments(source);
  for (const kept of ["漢字", "英単語", "残る"]) expect(out).toContain(kept);
  for (const gone of ["説明", "注釈", "続き", "後ろの注"])
    expect(out).not.toContain(gone);
});
