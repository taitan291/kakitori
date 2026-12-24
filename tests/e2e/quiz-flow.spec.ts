import { expect, test } from "@playwright/test";
import { drawOn, inkPixels, startKanji } from "./helpers";

test("出題 → 手書き → ○× → 確定 → 間違えた問題だけもう一度", async ({
  page,
}) => {
  await startKanji(page, 3);
  await drawOn(page);
  await page.getByRole("button", { name: "次の問題" }).click();
  await drawOn(page);
  await page.getByRole("button", { name: "次の問題" }).click();

  // 前の問題に戻っても書いた内容が残る
  await page.getByRole("button", { name: "前の問題" }).click();
  await expect.poll(() => inkPixels(page)).toBeGreaterThan(50);
  await page.getByRole("button", { name: "次の問題" }).click();

  // 未記入があると確認が出る
  await page.getByRole("button", { name: "採点へ進む" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("3問目");
  await dialog.getByRole("button", { name: "採点へ進む" }).click();

  await expect(page.getByTestId("correct-kanji")).toBeVisible();
  const confirm = page.getByRole("button", { name: "採点を確定" });
  await page.getByRole("button", { name: "正解（○）" }).click();
  await page.getByRole("button", { name: "不正解（×）" }).click();
  await expect(confirm).toBeDisabled();
  await page.getByRole("button", { name: "正解（○）" }).click();
  await confirm.click();
  await expect(page.getByTestId("score")).toHaveText(/2\s*\/\s*3/);

  await page.getByRole("button", { name: "× だけもう一度" }).click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 1");
  await page.getByRole("button", { name: "中断" }).click();
  await page.getByRole("button", { name: "破棄する" }).click();
  await expect(page.getByTestId("review-count")).toHaveText("1");
  await expect(page.getByText("これまでの解答: 3 問")).toBeVisible();
});

test("解答中に再読み込みしても手書きと位置が残り、再開できる", async ({
  page,
}) => {
  await startKanji(page, 3);
  await page.getByRole("button", { name: "次の問題" }).click();
  await drawOn(page);
  await page.waitForTimeout(800); // 自動保存（0.5秒後）を待つ
  await page.reload();
  await page.getByRole("button", { name: "続きから再開する" }).click();
  await expect(page.getByTestId("progress")).toHaveText("2 / 3");
  await expect.poll(() => inkPixels(page)).toBeGreaterThan(50);
});

test("解答中にブラウザの「戻る」で離れても、ホームから再開できる", async ({
  page,
}) => {
  await startKanji(page, 3);
  await drawOn(page);
  await page.goBack();
  await expect(page.getByTestId("range-count")).toBeVisible();
  await page.goto("/#/kanji");
  await page.getByRole("button", { name: "続きから再開する" }).click();
  await expect.poll(() => inkPixels(page)).toBeGreaterThan(50);
});

test("1問ずつ採点: 書くたびに答え合わせして○×を付け、最後に結果を見る", async ({
  page,
}) => {
  await page.goto("/#/setup");
  await page.getByRole("switch", { name: "1問ずつ採点する" }).click();
  await startKanji(page, 2);
  await drawOn(page);
  await page.getByRole("button", { name: "答え合わせ" }).click();
  await expect(page.getByTestId("correct-kanji")).toBeVisible();
  await expect(page.getByRole("button", { name: "次へ" })).toBeDisabled();
  await page.getByRole("button", { name: "正解（○）" }).click();

  // キーボードでも: Enter で答え合わせ、x で×、Enter で結果を見る
  await expect(page.getByTestId("progress")).toHaveText("2 / 2");
  await drawOn(page);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "結果を見る" })).toBeDisabled();
  await page.keyboard.press("x");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("score")).toHaveText(/1\s*\/\s*2/);
});
