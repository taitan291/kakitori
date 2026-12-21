import { expect, test } from "@playwright/test";

test("トップページで漢字と英単語を選べる", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "書き取りの勉強" }),
  ).toBeVisible();
  await page.getByRole("link", { name: /漢字/ }).click();
  await expect(
    page.getByRole("heading", { name: "漢字", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/#\/kanji$/);
  await page.goto("/");
  await page.getByRole("link", { name: /英単語/ }).click();
  await expect(page.getByRole("heading", { name: "英単語" })).toBeVisible();
});

test("ない画面を開くと「ページが見つかりません」が出て、トップへ戻れる", async ({
  page,
}) => {
  await page.goto("/#/nothing");
  await expect(
    page.getByRole("heading", { name: "ページが見つかりません" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "トップへ" }).click();
  await expect(
    page.getByRole("heading", { name: "書き取りの勉強" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/#\/$/);
});

test("ないパス用の 404.html がある", async ({ request }) => {
  const res = await request.get("/404.html");
  expect(res.ok()).toBe(true);
  expect(await res.text()).toContain("ページが見つかりません");
});
