import { expect, test } from "@playwright/test";
import { answerOne } from "./helpers";

test("書き出し → クリア → 読み込み（統合、2回目は増えない）", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "ダウンロードはPCで確認");
  await answerOne(page, false);
  await page.getByRole("link", { name: "設定" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "漢字のJSONを書き出す" }).click(),
  ]);
  const file = await download.path();

  // 「クリア」と入力するまで消せない
  await page.getByRole("button", { name: "統計データをクリア…" }).click();
  const clear = page.getByRole("button", { name: "クリアする" });
  await expect(clear).toBeDisabled();
  await page.getByLabel("確認の入力").fill("クリア");
  await clear.click();
  const kanji = page.getByTestId("data-kanji");
  await expect(kanji).toContainText("解答 0 件");

  const choose = async () => {
    await page.getByRole("button", { name: "JSONを読み込む（統合）" }).click();
    await page.getByLabel("バックアップファイル").setInputFiles(file);
  };
  const merge = page.getByRole("button", { name: "統合する" });
  await choose();
  await merge.click();
  await expect(kanji).toContainText("解答 1 件");
  await choose();
  await expect(page.getByTestId("import-kanji")).toContainText("重複 1 件");
  await expect(merge).toBeDisabled();

  // 復習リストも統合後の記録から計算される
  await page.goto("/#/kanji");
  await expect(page.getByTestId("review-count")).toHaveText("1");
});
