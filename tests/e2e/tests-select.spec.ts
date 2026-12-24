import { expect, test } from "@playwright/test";
import { openVocabSettings } from "./helpers";

// 見本（example/）には、漢字・英単語ともにテストが2つある（2026-2-1E = 前期期末、2026-2-2M = 後期中間）

test("漢字: 選んだテストだけを出し、次に開いたときも覚えている。全部外すと先に進めない", async ({
  page,
}) => {
  await page.goto("/#/kanji");
  const tests = page.getByTestId("kanji-tests");
  const midterm = tests.getByRole("checkbox", { name: /後期中間/ });
  const final = tests.getByRole("checkbox", { name: /前期期末/ });
  await expect(tests).toContainText("129 問"); // はじめは両方
  await midterm.uncheck();
  await expect(tests).toContainText("66 問");

  await page.goto("/#/list");
  await expect(page.getByTestId("list-count")).toHaveText("66 問");
  await page.goto("/#/kanji");
  await page.reload();
  await expect(midterm).not.toBeChecked();
  await expect(final).toBeChecked();

  await final.uncheck();
  await expect(page.getByTestId("kanji-tests-none")).toBeVisible();
  await expect(page.getByRole("link", { name: /出題する/ })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.goto("/#/setup"); // 直接開いてもホームに戻る
  await expect(page).toHaveURL(/#\/kanji$/);
});

test("英単語: 小テストを選んで出題し、小テストごとの統計に出る", async ({
  page,
}) => {
  await page.goto("/#/en");
  await openVocabSettings(page);
  await page.getByTestId("vocab-range-mode").selectOption("test");
  // いちばん新しいテスト（後期中間）がすべて選ばれる
  await expect(page.getByTestId("range-words")).toContainText("20 語");
  await page.getByLabel(/第2回（12月15日）/).uncheck();
  await expect(page.getByTestId("range-words")).toContainText("10 語");

  await page.getByRole("radio", { name: /^すべて/ }).check();
  await page.getByRole("button", { name: /^カード。/ }).click();
  for (let i = 0; i < 10; i++) {
    await page.getByRole("button", { name: "めくる" }).first().click();
    await page.getByRole("button", { name: "覚えた →" }).click();
  }
  await expect(page.getByTestId("score")).toHaveText(/10\s*\/\s*10/);

  await page.goto("/#/en/stats");
  const rows = page.getByTestId("group-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "第1回" })).toContainText("10/10");
  await expect(rows.filter({ hasText: "第2回" })).toContainText("0/10");
});
