import { expect, test, type Page } from "@playwright/test";
import { drawOn, inkPixels, startVocab } from "./helpers";

const keyboard = (page: Page) =>
  page.getByRole("button", { name: "キーボード", exact: true }).click();
const answerBox = (page: Page, n: number) => page.getByLabel(`${n}問目の答え`);
const score = (page: Page) => page.getByTestId("score");
const progress = (page: Page) => page.getByTestId("progress");
/** 番号のボタンの○×△ */
const mark = (page: Page, n: number, m: string) =>
  page.getByRole("button", { name: `${n}問目（${m}）` });

test("B 和訳（書く）: キーボードの問題は自動で、手書きの問題は自分で採点し、統計に出る", async ({
  page,
}) => {
  await startVocab(page, [1, 2], /^B 和訳（書く）/);
  await keyboard(page);
  // 順番はランダムなので、和訳から答えを決める
  const answer = (await page.locator("body").innerText()).includes("りんご")
    ? "apple"
    : "book";
  await answerBox(page, 1).fill(answer);
  await answerBox(page, 1).press("Enter");

  await expect(answerBox(page, 2)).toBeVisible(); // 2問目もキーボードで始まる
  await page.getByRole("button", { name: "手書き", exact: true }).click();
  await drawOn(page);
  await page.getByRole("button", { name: "採点へ進む" }).click();

  await expect(progress(page)).toHaveText("2 / 2"); // 手書きの問題から採点する
  await expect(mark(page, 1, "○")).toBeVisible();
  await page.getByRole("button", { name: "不正解（×）" }).click();
  await page.getByRole("button", { name: "採点を確定" }).click();
  await expect(score(page)).toHaveText(/1\s*\/\s*2/);

  await page.getByRole("button", { name: "ホーム", exact: true }).click();
  await expect(page.getByTestId("vocab-review-count")).toHaveText("1");
  await page.getByRole("link", { name: "統計" }).click();
  await expect(page.getByTestId("stats-answered")).toHaveText("2");
});

test("1問ずつ採点: 答え合わせで○×△が付き、Enter だけで進める", async ({
  page,
}) => {
  // 30 science。例文は Science で始まる
  await startVocab(page, [30, 30], /^B 和訳（書く）/, { each: true });
  await keyboard(page);
  await answerBox(page, 1).fill("science");
  await answerBox(page, 1).press("Enter");
  await expect(page.getByTestId("correct-word")).toHaveText("Science");
  await expect(mark(page, 1, "△")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(score(page)).toHaveText(/0\s*\/\s*1/); // △ は × と同じに数える
});

test("C 意味（書く）: 例文の中の意味だけが正解で、和訳のその場所を強調する", async ({
  page,
}) => {
  // 4 happy【形】幸せな，うれしい。和訳は「…会えてうれしかった」
  await startVocab(page, [4, 4], /^C 意味（書く）/, { each: true });
  await keyboard(page);
  await answerBox(page, 1).fill("幸せ");
  await answerBox(page, 1).press("Enter");
  await expect(page.getByTestId("correct-word")).toHaveText("うれしい");
  await expect(page.getByTestId("context-ja")).toHaveText("うれし");
  await expect(mark(page, 1, "×")).toBeVisible();
});

test("日→英（4択）", async ({ page }) => {
  await startVocab(page, [1, 1], /^日→英（4択）/);
  await page.getByRole("button", { name: /apple/ }).click();
  await expect(page.getByTestId("feedback")).toHaveText("正解！");
  await page.getByRole("button", { name: "結果を見る" }).click();
  await expect(score(page)).toHaveText(/1\s*\/\s*1/);
});

test.describe("紙の小テスト", () => {
  const INK = '[aria-label="紙面の手書き"]';
  const boxes = (page: Page) => page.getByTestId("answer-box");
  const zoom = (page: Page) => page.getByTestId("zoom");

  test.beforeEach(async ({ page }) => {
    await startVocab(page, [1, 30], /^小テスト（紙面）/);
    await expect(boxes(page)).toHaveCount(10);
  });

  test("紙面に直接書き、中断しても残り、問題ごとに採点して記録する", async ({
    page,
  }) => {
    const write = (i: number) =>
      drawOn(page, { canvas: page.locator(INK), over: boxes(page).nth(i) });
    for (let i = 1; i < 10; i++) await write(i);
    await page.getByRole("button", { name: "採点へ進む" }).click();
    await expect(page.getByRole("dialog")).toContainText("1問目");
    await page.getByRole("button", { name: "戻って書く" }).click();
    await write(0);

    await page.getByRole("button", { name: "中断" }).click();
    await page.getByRole("button", { name: "あとで再開" }).click();
    await expect(page.getByText("途中のテスト（10 問）")).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "続きから再開する" }).click();
    await expect.poll(() => inkPixels(page, INK)).toBeGreaterThan(0);

    await page.getByRole("button", { name: "採点へ進む" }).click();
    await expect(page.getByTestId("sheet-crop")).toBeVisible();
    for (let i = 0; i < 10; i++)
      await page
        .getByRole("button", { name: i < 7 ? "正解（○）" : "不正解（×）" })
        .click();
    await page.getByRole("button", { name: "採点を確定" }).click();
    await expect(score(page)).toHaveText(/7\s*\/\s*10/);
  });

  test("問題の PDF を出し、1問ずつの画面に切り替えて解ける", async ({
    page,
  }) => {
    await page.getByLabel("PDF").click();
    const [pdf] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "問題をダウンロード" }).click(),
    ]);
    expect(pdf.suggestedFilename()).toMatch(/-questions\.pdf$/);

    await page.getByLabel("PDF").click();
    await page.getByRole("button", { name: /1問ずつの画面で解く/ }).click();
    await keyboard(page);
    for (let i = 1; i <= 10; i++) {
      await answerBox(page, i).fill(i > 6 ? "ちがう" : "zzz");
      await answerBox(page, i).press("Enter");
    }
    // A・B は自動で×、C は訳と違うので自分で採点する（7問目から）
    await expect(progress(page)).toHaveText("7 / 10");
    await expect(mark(page, 6, "×")).toBeVisible();
    for (let i = 0; i < 4; i++)
      await page.getByRole("button", { name: "正解（○）" }).click();
    await page.getByRole("button", { name: "採点を確定" }).click();
    await expect(score(page)).toHaveText(/4\s*\/\s*10/);
  });

  test("拡大はボタンだけ。2本指は紙面を動かすだけで、拡大も線を書くこともしない", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "拡大" }).click();
    await page.getByRole("button", { name: "拡大" }).click();
    await expect(zoom(page)).toHaveText("150%");
    const scroller = page.getByTestId("sheet-scroller");
    const position = () =>
      scroller.evaluate((el) => ({ x: el.scrollLeft, y: el.scrollTop }));
    const start = await position();
    const view = (await scroller.boundingBox())!;
    const cx = view.x + view.width / 2;
    const cy = view.y + view.height / 2;
    const touch = (type: string, id: number, x: number, y: number) =>
      page.locator(INK).dispatchEvent(type, {
        pointerId: id,
        pointerType: "touch",
        isPrimary: id === 1,
        clientX: x,
        clientY: y,
      });
    // 2本の指を広げながら、中心を左上へ 60px 動かす
    await touch("pointerdown", 1, cx - 40, cy);
    await touch("pointerdown", 2, cx + 40, cy);
    for (let i = 1; i <= 6; i++) {
      await touch("pointermove", 1, cx - 40 - i * 20, cy - i * 10);
      await touch("pointermove", 2, cx + 40, cy - i * 10);
    }
    await touch("pointerup", 2, cx + 40, cy - 60);
    await touch("pointerup", 1, cx - 160, cy - 60);

    await expect(zoom(page)).toHaveText("150%");
    const end = await position();
    expect(end.x - start.x).toBeCloseTo(60, 0);
    expect(end.y - start.y).toBeCloseTo(60, 0);
    expect(await inkPixels(page, INK)).toBe(0);
  });
});

test("単語一覧: 発音記号と、英単語・例文の読み上げ", async ({ page }) => {
  // 音が出ないよう、読んだ文と声の言語だけ記録する
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [],
        addEventListener: () => {},
        cancel: () => {},
        speak: (u: SpeechSynthesisUtterance) =>
          spoken.push(`${u.lang}: ${u.text}`),
      },
    });
  });
  await page.goto("/#/en/list");
  const apple = page.getByTestId("word-list").locator("li").first();
  await expect(apple.getByTestId("ipa")).toHaveText("/ˈæpəl/");
  await apple.getByRole("button", { name: "英単語を読み上げる" }).click();
  await apple.getByRole("button", { name: "例文" }).click();
  await apple.getByRole("button", { name: "例文を読み上げる" }).click();
  expect(await page.evaluate("window.spoken")).toEqual([
    "en-US: apple",
    "en-US: I eat an apple every morning.",
  ]);
});

test("キーボード入力中に ↑ で前の問題へ戻り、↓ で次へ進む。打った答えは残る", async ({
  page,
}) => {
  await startVocab(page, [1, 2], /^B 和訳（書く）/);
  await keyboard(page);
  await answerBox(page, 1).fill("first");
  await page.keyboard.press("Enter");
  await expect(answerBox(page, 2)).toBeFocused();
  await page.keyboard.type("second");
  await page.keyboard.press("ArrowUp");
  await expect(answerBox(page, 1)).toBeFocused();
  await expect(answerBox(page, 1)).toHaveValue("first");
  await page.keyboard.press("ArrowDown");
  await expect(answerBox(page, 2)).toBeFocused();
  await expect(answerBox(page, 2)).toHaveValue("second");

  // 日本語の変換中の ↑ は変換候補を選ぶのに使うので、問題は変わらない
  await answerBox(page, 2).dispatchEvent("keydown", {
    key: "ArrowUp",
    isComposing: true,
  });
  await expect(progress(page)).toHaveText("2 / 2");
});

test("画面のキーボードが出ている間も、「前の問題」がキーボードの上に見える", async ({
  page,
}) => {
  await startVocab(page, [1, 2], /^A 空欄（書く）/);
  await keyboard(page);
  await expect(answerBox(page, 1)).toBeFocused();
  const visible = 400;
  const bottom = async () => {
    const b = (await page
      .getByRole("button", { name: "前の問題", exact: true })
      .boundingBox())!;
    return b.y + b.height;
  };
  expect(await bottom()).toBeGreaterThan(visible);
  // 自動テストの Chromium には画面のキーボードがないので、見えている高さだけを縮める
  await page.evaluate((h) => {
    const vv = window.visualViewport!;
    Object.defineProperty(vv, "height", { get: () => h });
    vv.dispatchEvent(new Event("resize"));
  }, visible);
  await expect.poll(bottom).toBeLessThanOrEqual(visible);
});
