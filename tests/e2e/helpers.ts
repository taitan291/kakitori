import { expect, type Locator, type Page } from "@playwright/test";

/**
 * canvas に横線を1本引く（合成した Pointer Events。端末の種類によらず動く）。
 * over を渡すと、その要素に重なる場所に引く
 */
export async function drawOn(
  page: Page,
  {
    canvas = page.locator("canvas").first(),
    over = canvas,
    pointerType = "pen",
  }: { canvas?: Locator; over?: Locator; pointerType?: string } = {},
) {
  // 欄の大きさが決まってから書く
  await expect
    .poll(async () => (await over.boundingBox())?.width ?? 0)
    .toBeGreaterThan(30);
  await over.scrollIntoViewIfNeeded();
  const box = (await over.boundingBox())!;
  await canvas.evaluate(
    (c, { box, pointerType }) => {
      const ev = (type: string, x: number) =>
        c.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 9,
            pointerType,
            clientX: box.x + box.width * x,
            clientY: box.y + box.height * 0.5,
            bubbles: true,
            cancelable: true,
          }),
        );
      ev("pointerdown", 0.2);
      for (let i = 1; i <= 6; i++) ev("pointermove", 0.2 + i * 0.1);
      ev("pointerup", 0.8);
    },
    { box, pointerType },
  );
}

/** canvas に描かれた画素の数 */
export async function inkPixels(page: Page, selector = "canvas") {
  return page
    .locator(selector)
    .first()
    .evaluate((c: HTMLCanvasElement) => {
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++;
      return n;
    });
}

/** 漢字の第49回から n 問を出題する */
export async function startKanji(page: Page, n: number) {
  await page.goto("/#/setup");
  const round = page.getByRole("button", { name: /第49回/ });
  await expect(round).toBeVisible(); // 問題データの読み込みを待つ
  const all = page.getByLabel("すべての回");
  await all.check(); // 一部だけ選ばれていても、一度すべてにしてから
  await all.uncheck();
  await round.click();
  await expect(page.getByTestId("range-count")).toHaveText("22");
  await page.getByLabel("自由に決める").check();
  await page.getByLabel("問題数").fill(String(n));
  await page.getByRole("button", { name: `${n} 問で始める` }).click();
  await expect(page.getByTestId("progress")).toHaveText(`1 / ${n}`);
}

/** 未記入のまま採点へ進む */
export async function finishBlank(page: Page) {
  const name = "採点へ進む";
  await page.getByRole("button", { name }).click();
  await page.getByRole("dialog").getByRole("button", { name }).click();
}

/** 1問だけ出題し、○か×で確定してホームに戻る */
export async function answerOne(
  page: Page,
  correct: boolean,
  from: "setup" | "review" = "setup",
) {
  if (from === "setup") await startKanji(page, 1);
  else {
    await page.goto("/#/review");
    await page.getByLabel("自由に決める").check();
    await page.getByLabel("問題数").fill("1");
    await page.getByRole("button", { name: "1 問で復習を始める" }).click();
  }
  await finishBlank(page);
  await page
    .getByRole("button", { name: correct ? "正解（○）" : "不正解（×）" })
    .click();
  await page.getByRole("button", { name: "採点を確定" }).click();
  await expect(page.getByTestId("score")).toBeVisible();
  await page.getByRole("button", { name: "ホーム", exact: true }).click();
}

/** 英単語のホームで、たたんである「範囲」と「出す単語」を開く */
export async function openVocabSettings(page: Page) {
  for (const id of ["vocab-range-box", "vocab-target-box"]) {
    const box = page.getByTestId(id);
    await expect(box).toBeAttached();
    if (!(await box.evaluate((d: HTMLDetailsElement) => d.open)))
      await box.locator("summary").click();
    await expect(box).toHaveAttribute("open", "");
  }
}

/** 英単語の範囲と問題数（すべて）を決め、mode のボタンを押して始める */
export async function startVocab(
  page: Page,
  [from, to]: [number, number],
  mode: RegExp,
  { each = false } = {},
) {
  await page.goto("/#/en");
  await openVocabSettings(page);
  await page.getByLabel("開始番号").fill(String(from));
  await page.getByLabel("終了番号").fill(String(to));
  await expect(page.getByTestId("range-words")).toContainText(
    `${to - from + 1} 語`,
  );
  await page.getByRole("radio", { name: /^すべて/ }).check();
  if (each)
    await page.getByLabel(/書いて答えるテストを1問ずつ採点する/).check();
  await page.getByRole("button", { name: mode }).click();
}
