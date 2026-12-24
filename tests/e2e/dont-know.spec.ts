import { expect, test } from "@playwright/test";
import { drawOn, startKanji, startVocab } from "./helpers";

/** 「分からない」（2026-12-08 ユーザー要望）: どの問題でも押すとすぐ正しい答えを見せ、×で記録する */

test("漢字: 押すと答えを見せ、採点では×のまま", async ({ page }) => {
  await startKanji(page, 2);
  await page.getByTestId("dont-know").click();
  await expect(page.getByTestId("correct-kanji")).toBeVisible();
  await page.getByRole("button", { name: "次の問題" }).click();
  await drawOn(page);
  await page.getByRole("button", { name: "採点へ進む" }).click();

  // 未記入とは聞かれず、書いた2問目から採点する
  await expect(page.getByTestId("progress")).toHaveText("2 / 2");
  await page.getByRole("button", { name: "正解（○）" }).click();
  await page.getByRole("button", { name: "前へ" }).click();
  await expect(page.getByTestId("gave-up")).toBeVisible();
  await page.keyboard.press("o"); // 付け直せない
  await page.getByRole("button", { name: "採点を確定" }).click();
  await expect(page.getByTestId("score")).toHaveText(/1\s*\/\s*2/);
});

test("英単語の4択とカード", async ({ page }) => {
  for (const mode of [/^日→英（4択）/, /^カード。/]) {
    await startVocab(page, [1, 1], mode);
    await page.getByTestId("dont-know").click();
    await expect(page.getByTestId("feedback")).toContainText("分からない");
    await page.getByRole("button", { name: "結果を見る" }).click();
    await expect(page.getByTestId("score")).toHaveText(/0\s*\/\s*1/);
  }
});
