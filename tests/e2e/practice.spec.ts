import { expect, test } from "@playwright/test";
import { answerOne, finishBlank, startKanji } from "./helpers";

test("採点後に、間違えた問題を練習してから解き直せる", async ({ page }) => {
  await startKanji(page, 2);
  await page.getByRole("button", { name: "次の問題" }).click();
  await finishBlank(page);
  const wrong = page.getByRole("button", { name: "不正解（×）" });
  await wrong.click();
  await expect(page.getByTestId("progress")).toHaveText("2 / 2"); // 自動で次へ
  await wrong.click();
  await page.getByRole("button", { name: "採点を確定" }).click();

  await page.getByRole("button", { name: "× を練習してからもう一度" }).click();
  await expect(page.getByTestId("practice-kanji")).toBeVisible();
  await page.getByRole("button", { name: "次の問題" }).click();
  await expect(page.getByTestId("progress")).toHaveText("2 / 2");
  await page.getByRole("button", { name: "練習を終えてもう一度解く" }).click();
  await expect(page.getByRole("button", { name: "中断" })).toBeVisible();
  await expect(page.getByTestId("progress")).toHaveText("1 / 2");
});

test("途中の回があるときは、練習を始める前に破棄してよいかを聞く", async ({
  page,
}) => {
  await answerOne(page, false); // 復習リストに1件
  await startKanji(page, 2);
  await page.getByRole("button", { name: "中断" }).click();
  await page.getByRole("button", { name: "あとで再開" }).click();

  await page.getByRole("link", { name: /復習する/ }).click();
  await page.getByRole("button", { name: "練習してから復習する" }).click();
  await expect(page.getByRole("dialog")).toContainText("途中の回があります");
  await page.getByRole("button", { name: "破棄して始める" }).click();
  await page.getByRole("button", { name: "練習を終えて復習を始める" }).click();
  // もう聞かれずに、復習の回が始まる
  await expect(page.getByRole("button", { name: "中断" })).toBeVisible();
  await expect(page.getByTestId("progress")).toHaveText("1 / 1");
});
