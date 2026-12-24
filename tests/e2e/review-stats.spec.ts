import { expect, test } from "@playwright/test";
import { answerOne } from "./helpers";

test("× で復習リストに入り、3回続けて ○ で外れる。統計にも反映される", async ({
  page,
}) => {
  await page.goto("/#/kanji");
  await answerOne(page, false);
  await expect(page.getByTestId("review-count")).toHaveText("1");
  await answerOne(page, true, "review");
  await expect(page.getByTestId("review-count")).toHaveText("1");
  await expect(page.getByTestId("review-remaining")).toHaveText(
    "外れるまで あと2回 1件",
  );
  await answerOne(page, true, "review");
  await expect(page.getByTestId("review-count")).toHaveText("1");
  await expect(page.getByTestId("review-remaining")).toHaveText(
    "外れるまで あと1回 1件",
  );
  await answerOne(page, true, "review");
  await expect(page.getByTestId("review-count")).toHaveText("0");

  await page.getByRole("link", { name: "統計" }).click();
  await expect(page.getByTestId("stats-answered")).toHaveText("4");
  await expect(page.getByTestId("stats-rate")).toHaveText("75%");
  // 3回続けて○で復習リストから外れたので「覚えた」
  await expect(page.getByTestId("stats-known")).toHaveText("1");
  await expect(page.getByTestId("stats-review")).toHaveText("0");
  // 2回以上解いて間違えたことがあるので苦手な漢字に出る
  await expect(page.getByTestId("weak-list").getByRole("listitem")).toHaveCount(
    1,
  );
  await page.getByRole("tab", { name: "苦手" }).click();
  await page.getByRole("button", { name: "全部選ぶ" }).click();
  await page.getByRole("button", { name: "選んだ 1 件で出題" }).click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 1");
});

test("統計から多めに出題するときは問題数を選ぶ。窓は Esc でも閉じられる", async ({
  page,
}) => {
  await page.goto("/#/stats");
  const start = page.getByRole("button", { name: /^まだの.*で出題$/ });
  const dialog = page.getByRole("dialog");
  await start.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await start.click();
  await dialog.getByLabel("5問", { exact: true }).check();
  await dialog.getByRole("button", { name: "5 問で始める" }).click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 5");
});
