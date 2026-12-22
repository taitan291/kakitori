import { expect, test, type Page } from "@playwright/test";

/** Service Worker の管理下で開き直し、問題データを端末に保存した状態にする */
async function openTwice(page: Page, url: string) {
  await page.goto(url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}

const isSaved = (page: Page, path: string) =>
  page.evaluate(
    async (p) => !!(await caches.match(p, { cacheName: "questions" })),
    path,
  );

test.describe("起動", () => {
  test.skip(({ isMobile }) => isMobile, "PCの Chromium で確認");

  test("例文が届く前に英単語のホームを出し、始めるときに例文を待つ", async ({
    page,
  }) => {
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    await page.route("**/data/vocab-sentences.json", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/#/en");
    const quiz = page.getByRole("button", { name: /^小テスト/ }).first();
    await expect(quiz).toBeVisible();
    await quiz.click();
    await expect(page.getByText("例文を読み込み中…")).toBeVisible();
    release();
    await expect(page).toHaveURL(/#\/en\/(sheet|write)$/);
  });

  test("例文を読めなければ知らせ、もう一度押すとやり直す", async ({ page }) => {
    let fail = true;
    await page.route("**/data/vocab-sentences.json", (route) =>
      fail ? route.abort() : route.continue(),
    );
    await page.goto("/#/en");
    const quiz = page.getByRole("button", { name: /^小テスト/ }).first();
    await quiz.click();
    await expect(page.getByRole("alert")).toContainText(
      "例文を読み込めませんでした",
    );
    fail = false;
    await quiz.click();
    await expect(page).toHaveURL(/#\/en\/(sheet|write)$/);
  });

  test("データの応答がなくても、保存したものですぐ出す", async ({
    page,
    context,
  }) => {
    await openTwice(page, "/#/kanji");
    await expect(page.getByRole("link", { name: "出題する" })).toBeVisible();
    await expect.poll(() => isSaved(page, "/data/questions.json")).toBe(true);
    await context.route("**/data/*.json", () => {}); // 応答しない
    await page.reload();
    await expect(page.getByRole("link", { name: "出題する" })).toBeVisible({
      timeout: 3000, // Service Worker がネットをあきらめる4秒より早く出る
    });
  });

  test("新しい問題データは、ホームに戻ったときに反映する", async ({
    page,
    context,
  }) => {
    await openTwice(page, "/#/setup");
    await expect(page.getByTestId("range-count")).toHaveText("129");
    await expect.poll(() => isSaved(page, "/data/questions.json")).toBe(true);
    // 1問だけのデータに変わったことにする
    const fetched = context.waitForEvent("requestfinished", (r) =>
      r.url().endsWith("/data/questions.json"),
    );
    await context.route("**/data/questions.json", async (route) => {
      const all = (await (await route.fetch()).json()) as Record<
        string,
        Record<string, unknown>
      >;
      const [round, items] = Object.entries(all)[0]!;
      const [n, q] = Object.entries(items)[0]!;
      await route.fulfill({ json: { [round]: { [n]: q } } });
    });
    await page.reload();
    await fetched;
    await expect(page.getByTestId("range-count")).toHaveText("129");
    await page.goto("/#/kanji");
    await page.getByRole("link", { name: "出題する" }).click();
    await expect(page.getByTestId("range-count")).toHaveText("1");
  });

  test("ログインが切れていたら、保存したデータがあってもログイン画面へ移る", async ({
    page,
    context,
  }) => {
    await openTwice(page, "/#/kanji");
    await expect.poll(() => isSaved(page, "/data/questions.json")).toBe(true);
    await context.route("**/data/*.json", (route) =>
      route.fulfill({ status: 401, body: "Unauthorized" }),
    );
    await page.reload();
    await page.waitForURL(/\/login\?next=/);
  });

  test("英単語も、一度開けばオフラインで始められる", async ({
    page,
    context,
  }) => {
    await openTwice(page, "/#/en");
    await expect
      .poll(() => isSaved(page, "/data/vocab-sentences.json"))
      .toBe(true);
    await context.setOffline(true);
    await page.reload();
    await page
      .getByRole("button", { name: /^小テスト/ })
      .first()
      .click();
    await expect(page).toHaveURL(/#\/en\/(sheet|write)$/);
    await context.setOffline(false);
  });
});
