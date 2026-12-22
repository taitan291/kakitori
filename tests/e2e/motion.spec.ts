import { expect, test, type Page } from "@playwright/test";
import { drawOn, inkPixels, selectOnlyRound } from "./helpers";

/** 画面の動き（仕様書 3.5） */

/** 動かした要素の数を数える（element.animate と CSS のアニメーション） */
async function countMotion(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { motions: number };
    w.motions = 0;
    const original = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      w.motions++;
      return original.apply(this, args);
    };
    document.addEventListener("animationstart", () => w.motions++);
  });
}
const motions = (page: Page) =>
  page.evaluate(() => (window as unknown as { motions: number }).motions);

async function startTwo(page: Page) {
  await page.goto("/#/setup");
  await selectOnlyRound(page, 49);
  await page.getByLabel("自由に決める").check();
  await page.getByLabel("問題数").fill("2");
  await page.getByRole("button", { name: "2 問で始める" }).click();
  await expect(page.locator("canvas")).toBeVisible();
}

test("次の問題へ移ってすぐ書いても、書いた線が残る。手書きの欄は動かない", async ({
  page,
}) => {
  await startTwo(page);
  await page.waitForTimeout(300);
  const before = await page.locator("canvas").boundingBox();
  await page.getByRole("button", { name: "次の問題" }).click();
  await expect(page.getByTestId("progress")).toHaveText("2 / 2");
  expect(await page.locator("canvas").boundingBox()).toEqual(before);
  await drawOn(page);
  expect(await inkPixels(page)).toBeGreaterThan(0);
});

test("画面の移動・問題の移動で動く", async ({ page }) => {
  await countMotion(page);
  await startTwo(page);
  const n = await motions(page);
  await page.getByRole("button", { name: "次の問題" }).click();
  await expect.poll(() => motions(page)).toBeGreaterThan(n);
});

test("「視差効果を減らす」がオンなら動かさない", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await countMotion(page);
  await startTwo(page);
  await page.getByRole("button", { name: "次の問題" }).click();
  await page.getByRole("button", { name: "採点へ進む" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await motions(page)).toBe(0);
});
