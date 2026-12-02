import { expect, test, type Page } from "@playwright/test";
import { drawOn, inkPixels } from "./helpers";

/** 英単語のホームで範囲と問題数（すべて）を決める */
async function setRange(page: Page, from: number, to: number) {
  await page.goto("/#/en");
  await page.getByLabel("開始番号").fill(String(from));
  await page.getByLabel("終了番号").fill(String(to));
  await expect(page.getByTestId("range-words")).toContainText(
    `${to - from + 1} 語`,
  );
  await page.getByRole("radio", { name: /^すべて/ }).check();
}

test("英単語のホームは見本データ（30語）の範囲を出す", async ({ page }) => {
  await page.goto("/#/en");
  await expect(page.getByText("全 30 語")).toBeVisible();
  await expect(page.getByTestId("range-words")).toContainText("25 語");
  await page.getByLabel("終了番号").fill("31");
  await expect(page.getByRole("alert")).toContainText("1〜30");
});

test("手書きの書き取り: 横長の4本線の欄に書いて、自己採点して記録する", async ({
  page,
}) => {
  await setRange(page, 1, 2);
  await page.getByRole("button", { name: /手書きの書き取り/ }).click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 2");

  const canvas = page.locator("canvas").first();
  const box = await canvas.boundingBox();
  expect(box!.width).toBeGreaterThan(box!.height * 2); // 横長
  const bg = await canvas.evaluate((c) => getComputedStyle(c).backgroundImage);
  expect(bg.match(/linear-gradient/g)?.length).toBe(4); // 4本線

  await drawOn(page);
  expect(await inkPixels(page)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "次の問題" }).click();
  await drawOn(page);
  await page.getByRole("button", { name: "採点へ進む" }).click();

  await expect(page.getByRole("heading", { name: "自己採点" })).toBeVisible();
  await expect(page.getByTestId("correct-word")).toBeVisible();
  await page.getByRole("button", { name: "正解（○）" }).click();
  await page.getByRole("button", { name: "不正解（×）" }).click();
  await page.getByRole("button", { name: "採点を確定" }).click();
  await expect(page.getByTestId("score")).toContainText("1");
  await expect(page.getByText("間違えた単語（1語）")).toBeVisible();

  // 復習リストに入る
  await page.getByRole("button", { name: "英単語のホームへ" }).click();
  await expect(page.getByTestId("vocab-review-count")).toHaveText("1");

  // 統計に出る
  await page.getByRole("link", { name: "統計" }).click();
  await expect(page.getByTestId("vocab-total")).toHaveText("2");
  await page.getByRole("tab", { name: "モードごと" }).click();
  await expect(
    page.getByRole("cell", { name: "手書きの書き取り" }),
  ).toBeVisible();
});

test("書き取りを中断して、あとで再開できる", async ({ page }) => {
  await setRange(page, 3, 3);
  await page.getByRole("button", { name: /手書きの書き取り/ }).click();
  // 欄の大きさが決まってから書く
  await expect
    .poll(
      async () =>
        (await page.locator("canvas").first().boundingBox())?.width ?? 0,
    )
    .toBeGreaterThan(100);
  await drawOn(page);
  await page.getByRole("button", { name: "中断" }).click();
  await page.getByRole("button", { name: "あとで再開" }).click();
  // 保存が終わってホームに戻ってから読み込み直す
  await expect(page.getByText("途中の書き取り（1 語）")).toBeVisible();
  await page.reload();
  await expect(page.getByText("途中の書き取り（1 語）")).toBeVisible();
  await page.getByRole("button", { name: "続きから再開する" }).click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 1");
  await expect.poll(() => inkPixels(page)).toBeGreaterThan(0);
});

test("途中の書き取りがあるときに新しく始めると、漢字と同じダイアログで破棄してよいかを聞く", async ({
  page,
}) => {
  await setRange(page, 3, 3);
  await page.getByRole("button", { name: /手書きの書き取り/ }).click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 1");
  await page.getByRole("button", { name: "中断" }).click();
  await page.getByRole("button", { name: "あとで再開" }).click();
  await expect(page.getByText("途中の書き取り（1 語）")).toBeVisible();

  await page.getByRole("button", { name: /手書きの書き取り/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("途中の書き取りがあります");
  await page.getByRole("button", { name: "やめる" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("途中の書き取り（1 語）")).toBeVisible();

  await page.getByRole("button", { name: /手書きの書き取り/ }).click();
  await page.getByRole("button", { name: "破棄して始める" }).click();
  await expect(page).toHaveURL(/#\/en\/write$/);
  await expect(page.getByTestId("progress")).toHaveText("1 / 1");
});

test("漢字と英単語のホームに、トップと設定へのリンクがある", async ({
  page,
}) => {
  for (const hash of ["#/kanji", "#/en"]) {
    await page.goto(`/${hash}`);
    await expect(page.getByRole("link", { name: "設定" })).toBeVisible();
    await page.getByRole("link", { name: "トップ" }).click();
    await expect(page).toHaveURL(/#\/$/);
  }
});

test("タイピング: 正しく打てば正解", async ({ page }) => {
  await setRange(page, 1, 1);
  await page.getByRole("button", { name: /タイピング/ }).click();
  await page.getByLabel("英単語").fill("Apple");
  await page.getByRole("button", { name: "答える" }).click();
  await expect(page.getByTestId("feedback")).toHaveText("正解！");
  await page.getByRole("button", { name: "結果を見る" }).click();
  await expect(page.getByTestId("score")).toHaveText(/1\s*\/\s*1/);
});

test("文章の穴埋め: 文中の形で答える", async ({ page }) => {
  await setRange(page, 10, 10); // study → studied
  await page.getByRole("button", { name: /文章の穴埋め/ }).click();
  await page.getByLabel("英単語").fill("study");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("feedback")).toContainText("studied");
  await expect(page.getByText("原形ではなく")).toBeVisible();
});

test("4択（日→英）とフラッシュカード", async ({ page }) => {
  await setRange(page, 1, 1);
  await page.getByRole("button", { name: /4択クイズ（日→英）/ }).click();
  await page.getByRole("button", { name: /apple/ }).click();
  await expect(page.getByTestId("feedback")).toHaveText("正解！");
  await page.getByRole("button", { name: "結果を見る" }).click();
  await page.getByRole("button", { name: "英単語のホームへ" }).click();

  await page.getByRole("button", { name: /フラッシュカード/ }).click();
  await expect(page.getByTestId("flash-word")).toHaveText("apple");
  await page.getByRole("button", { name: "めくる" }).first().click();
  await page.getByRole("button", { name: "覚えた →" }).click();
  await expect(page.getByTestId("score")).toHaveText(/1\s*\/\s*1/);
});

test("単語一覧: 範囲の単語と、全体からの検索", async ({ page }) => {
  await setRange(page, 1, 5);
  await page.getByRole("link", { name: "単語一覧" }).click();
  await expect(page.getByTestId("list-count")).toHaveText("1〜5（5 語）");
  await page.getByLabel("文字で探す").fill("図書館");
  await expect(page.getByTestId("word-list")).toContainText("library");
});

test("書き取り: 1問ずつ手書きとキーボードを切り替えられ、打った問題は自動で○×", async ({
  page,
}) => {
  await setRange(page, 1, 2);
  await page.getByRole("button", { name: /手書きの書き取り/ }).click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 2");

  // 1問目はキーボードで正しく打つ（順番はランダムなので意味から答えを決める）
  await page.getByRole("button", { name: "キーボード", exact: true }).click();
  const meaning = await page.getByTestId("write-meaning").innerText();
  const answer = meaning.includes("りんご") ? "apple" : "book";
  await page.getByLabel("1問目の答え").fill(answer);
  await page.getByLabel("1問目の答え").press("Enter");

  // 2問目もキーボードで始まる。手書きに戻して書く
  await expect(page.getByTestId("progress")).toHaveText("2 / 2");
  await expect(page.getByLabel("2問目の答え")).toBeVisible();
  await page.getByRole("button", { name: "手書き", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await page.locator("canvas").first().boundingBox())?.width ?? 0,
    )
    .toBeGreaterThan(100);
  await drawOn(page);
  await page.getByRole("button", { name: "採点へ進む" }).click();

  // 手書きの問題から採点する。キーボードの問題はもう○になっている
  await expect(page.getByRole("heading", { name: "自己採点" })).toBeVisible();
  await expect(page.getByTestId("progress")).toHaveText("2 / 2");
  await expect(page.getByRole("button", { name: "1問目（○）" })).toBeVisible();
  await page.getByRole("button", { name: "正解（○）" }).click();
  await page.getByRole("button", { name: "1問目（○）" }).click();
  await expect(page.getByTestId("typed-answer")).toHaveText(answer);
  await page.getByRole("button", { name: "採点を確定" }).click();
  await expect(page.getByTestId("score")).toHaveText(/2\s*\/\s*2/);

  // キーボードで答えた問題はタイピングとして記録される
  await page.getByRole("button", { name: "英単語のホームへ" }).click();
  await page.getByRole("link", { name: "統計" }).click();
  await page.getByRole("tab", { name: "モードごと" }).click();
  await expect(page.getByRole("cell", { name: "タイピング" })).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "手書きの書き取り" }),
  ).toBeVisible();
});
