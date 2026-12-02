import { expect, test } from "@playwright/test";

// 見本（example/）には、漢字・英単語ともにテストが2つある（2026-2-1E = 前期期末、2026-2-2M = 後期中間）

test("漢字: テストを選ぶと、そのテストの回だけになり、次に開いたときも覚えている", async ({
  page,
}) => {
  await page.goto("/#/kanji");
  const select = page.getByTestId("kanji-test");
  await expect(select).toHaveValue("");
  await expect(select.locator("option")).toHaveText([
    "すべてのテスト（129 問）",
    "2026年 2年 後期中間（63 問）",
    "2026年 2年 前期期末（66 問）",
  ]);
  await select.selectOption("2026-2-1E");

  await page.goto("/#/list");
  await expect(page.getByTestId("test-badge")).toHaveText(
    "2026年 2年 前期期末",
  );
  await expect(page.getByText("66 問").first()).toBeVisible();
  await expect(page.getByText("第52回")).toHaveCount(0);

  await page.reload();
  await page.goto("/#/kanji");
  await expect(page.getByTestId("kanji-test")).toHaveValue("2026-2-1E");
  await page.getByTestId("kanji-test").selectOption("");
  await page.goto("/#/list");
  await expect(page.getByTestId("test-badge")).toHaveCount(0);
});

test("英単語: テストの範囲で小テストを選んで出題し、テストごとの統計に出る", async ({
  page,
}) => {
  await page.goto("/#/en");
  await page.getByTestId("vocab-test").selectOption("2026-2-2M");
  const quizzes = page.getByTestId("vocab-quizzes");
  await expect(quizzes.getByRole("checkbox")).toHaveCount(2);
  await expect(page.getByTestId("range-words")).toContainText("20 語");

  await quizzes.getByLabel(/第2回（12月15日）/).uncheck();
  await expect(page.getByTestId("range-words")).toContainText("10 語");
  await quizzes.getByLabel(/第1回（12月8日）/).uncheck();
  await expect(page.getByRole("alert")).toContainText("小テストを1つ以上");
  await quizzes.getByLabel(/第1回（12月8日）/).check();

  await page.getByRole("radio", { name: /^すべて/ }).check();
  await page.getByRole("button", { name: /フラッシュカード/ }).click();
  for (let i = 0; i < 10; i++) {
    await page.getByRole("button", { name: "めくる" }).first().click();
    await page.getByRole("button", { name: "覚えた →" }).click();
  }
  await expect(page.getByTestId("score")).toHaveText(/10\s*\/\s*10/);

  await page.goto("/#/en/stats");
  await page.getByRole("tab", { name: "テストごと" }).click();
  const table = page
    .getByTestId("vocab-test-stats")
    .filter({ hasText: "2026年 2年 後期中間" });
  await expect(
    table.getByRole("row", { name: /第1回（12月8日）/ }),
  ).toContainText("10 / 10");
  await expect(
    table.getByRole("row", { name: /第2回（12月15日）/ }),
  ).toContainText("0 / 10");
});

test("英単語の単語一覧: テストを選ぶと小テストの回ごと（日付つき）に分けて並べる", async ({
  page,
}) => {
  await page.goto("/#/en/list");
  await expect(page.getByTestId("list-group")).toHaveCount(0);
  await page.getByTestId("list-view").selectOption("2026-2-2M");
  const groups = page.getByTestId("list-group");
  await expect(groups).toHaveCount(2);
  await expect(groups.nth(0)).toContainText("第1回（12月8日）");
  await expect(groups.nth(0)).toContainText("1〜10（10 語）");
  await expect(groups.nth(1)).toContainText("第2回（12月15日）");
  await expect(page.getByTestId("list-count")).toContainText("20 語");
  await expect(page.getByTestId("word-list").nth(1)).toContainText("11");
});
