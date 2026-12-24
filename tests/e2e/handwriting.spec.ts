import { expect, test } from "@playwright/test";
import { drawOn, inkPixels } from "./helpers";

test("書く・消す・1つ戻す・やり直す・全部消す", async ({ page }) => {
  await page.goto("/#/trial");
  const press = (name: string) => page.getByRole("button", { name }).click();
  await drawOn(page);
  const written = await inkPixels(page);
  expect(written).toBeGreaterThan(50);

  await press("1つ戻す");
  expect(await inkPixels(page)).toBe(0);
  await press("やり直す");
  expect(await inkPixels(page)).toBe(written);

  await press("全部消す");
  expect(await inkPixels(page)).toBe(0);
  await press("1つ戻す");
  expect(await inkPixels(page)).toBe(written);

  await press("消しゴム");
  await drawOn(page);
  expect(await inkPixels(page)).toBeLessThan(written);
});

test("ペン入力のみのときは指の入力を無視する", async ({ page }) => {
  await page.goto("/#/settings");
  await page.getByLabel("ペン入力のみ").check();
  await page.getByRole("link", { name: "試し書きする" }).click();
  await drawOn(page, { pointerType: "touch" });
  expect(await inkPixels(page)).toBe(0);
  await drawOn(page);
  expect(await inkPixels(page)).toBeGreaterThan(50);
});
