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

test("B 和訳つきの空欄に入る英単語を書く: 横長の4本線の欄に書いて、自己採点して記録する", async ({
  page,
}) => {
  await setRange(page, 1, 2);
  await page
    .getByRole("button", { name: /^B 和訳つきの空欄に入る英単語を書く/ })
    .click();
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
    page.getByRole("cell", { name: "B 和訳つきの空欄に入る英単語を書く" }),
  ).toBeVisible();
});

test("テストを中断して、あとで再開できる", async ({ page }) => {
  await setRange(page, 3, 3);
  await page
    .getByRole("button", { name: /^B 和訳つきの空欄に入る英単語を書く/ })
    .click();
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
  await expect(page.getByText("途中のテスト（1 問）")).toBeVisible();
  await page.reload();
  await expect(page.getByText("途中のテスト（1 問）")).toBeVisible();
  await page.getByRole("button", { name: "続きから再開する" }).click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 1");
  await expect.poll(() => inkPixels(page)).toBeGreaterThan(0);
});

test("途中のテストがあるときに新しく始めると、漢字と同じダイアログで破棄してよいかを聞く", async ({
  page,
}) => {
  await setRange(page, 3, 3);
  await page
    .getByRole("button", { name: /^B 和訳つきの空欄に入る英単語を書く/ })
    .click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 1");
  await page.getByRole("button", { name: "中断" }).click();
  await page.getByRole("button", { name: "あとで再開" }).click();
  await expect(page.getByText("途中のテスト（1 問）")).toBeVisible();

  await page
    .getByRole("button", { name: /^B 和訳つきの空欄に入る英単語を書く/ })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("途中のテストがあります");
  await page.getByRole("button", { name: "やめる" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("途中のテスト（1 問）")).toBeVisible();

  await page
    .getByRole("button", { name: /^B 和訳つきの空欄に入る英単語を書く/ })
    .click();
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

test("小テスト形式: 範囲から A 3・B 3・C 4 の10問を作り、1問ずつの画面ではキーボードの答えを自動で採点する", async ({
  page,
}) => {
  await setRange(page, 1, 30);
  await page
    .getByRole("button", { name: /^小テストの10問を紙面に書く/ })
    .click();
  // 紙面から1問ずつの画面に切り替える
  await expect(page).toHaveURL(/#\/en\/sheet$/);
  await page.getByLabel("PDF").click();
  await page.getByRole("button", { name: /1問ずつの画面で解く/ }).click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 10");
  await expect(page.getByTestId("test-kind")).toHaveText("A 空欄・書く");
  await expect(page.getByTestId("word-box").locator("li")).toHaveCount(5);

  // すべてキーボードで、わざと違う答えを打つ
  await page.getByRole("button", { name: "キーボード", exact: true }).click();
  for (let i = 1; i <= 10; i++) {
    await expect(page.getByTestId("progress")).toHaveText(`${i} / 10`);
    const kind =
      i <= 3
        ? "A 空欄・書く"
        : i <= 6
          ? "B 和訳つき空欄・書く"
          : "C 太字の意味・書く";
    await expect(page.getByTestId("test-kind")).toHaveText(kind);
    if (i > 6) await expect(page.getByTestId("bold-word")).toBeVisible();
    await page.getByLabel(`${i}問目の答え`).fill(i > 6 ? "ちがう" : "zzz");
    await page.getByLabel(`${i}問目の答え`).press("Enter");
  }

  // A・B は自動で×、C は訳と違うので自分で採点する（7問目から）
  await expect(page.getByRole("heading", { name: "自己採点" })).toBeVisible();
  await expect(page.getByTestId("progress")).toHaveText("7 / 10");
  await expect(page.getByRole("button", { name: "1問目（×）" })).toBeVisible();
  await expect(page.getByText("自動では判定できなかった")).toBeVisible();
  for (let i = 0; i < 4; i++)
    await page.getByRole("button", { name: "正解（○）" }).click();
  await page.getByRole("button", { name: "採点を確定" }).click();
  await expect(page.getByTestId("score")).toHaveText(/4\s*\/\s*10/);

  await page.getByRole("button", { name: "英単語のホームへ" }).click();
  await page.getByRole("link", { name: "統計" }).click();
  await page.getByRole("tab", { name: "モードごと" }).click();
  for (const name of [
    "A 空欄に入る英単語を書く",
    "B 和訳つきの空欄に入る英単語を書く",
    "C 太字の英単語の意味を書く",
  ])
    await expect(page.getByRole("cell", { name })).toBeVisible();
});

test("C 太字の英単語の意味を書く: 手書きの欄に4本線を引かない", async ({
  page,
}) => {
  await setRange(page, 1, 1);
  await page
    .getByRole("button", { name: /^C 太字の英単語の意味を書く/ })
    .click();
  await expect(page.getByTestId("bold-word")).toHaveText("apple");
  const canvas = page.locator("canvas").first();
  await expect
    .poll(async () => (await canvas.boundingBox())?.width ?? 0)
    .toBeGreaterThan(100);
  const bg = await canvas.evaluate((c) => getComputedStyle(c).backgroundImage);
  expect(bg).not.toContain("linear-gradient");
});

test("ホームは小テスト・テスト（4択）・練習に分かれ、前のタイピング・穴埋めは出さない", async ({
  page,
}) => {
  await page.goto("/#/en");
  const section = (name: RegExp) =>
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name }) });
  await expect(section(/^小テスト/).getByRole("button")).toHaveText([
    /^小テストの10問を紙面に書く/,
  ]);
  await expect(section(/^テスト（4択）/).getByRole("button")).toHaveText([
    /^A 空欄に入る英単語を選ぶ/,
    /^B 和訳つきの空欄に入る英単語を選ぶ/,
    /^C 太字の英単語の意味を選ぶ/,
  ]);
  await expect(section(/^練習/).getByRole("button")).toHaveText([
    /^英単語の意味をカードで覚える/,
    /^英単語の意味を選ぶ/,
    /^意味に合う英単語を選ぶ/,
    /^A 空欄に入る英単語を書く/,
    /^B 和訳つきの空欄に入る英単語を書く/,
    /^C 太字の英単語の意味を書く/,
  ]);
  await expect(page.getByRole("button", { name: /前の形|打つ/ })).toHaveCount(
    0,
  );
});

test("意味に合う英単語を選ぶ（4択）とカード", async ({ page }) => {
  await setRange(page, 1, 1);
  await page.getByRole("button", { name: /^意味に合う英単語を選ぶ/ }).click();
  await page.getByRole("button", { name: /apple/ }).click();
  await expect(page.getByTestId("feedback")).toHaveText("正解！");
  await page.getByRole("button", { name: "結果を見る" }).click();
  await page.getByRole("button", { name: "英単語のホームへ" }).click();

  await page
    .getByRole("button", { name: /^英単語の意味をカードで覚える/ })
    .click();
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

test("テスト: 1問ずつ手書きとキーボードを切り替えられ、打った問題は自動で○×", async ({
  page,
}) => {
  await setRange(page, 1, 2);
  await page
    .getByRole("button", { name: /^B 和訳つきの空欄に入る英単語を書く/ })
    .click();
  await expect(page.getByTestId("progress")).toHaveText("1 / 2");

  // 1問目はキーボードで正しく打つ（順番はランダムなので和訳から答えを決める）
  await page.getByRole("button", { name: "キーボード", exact: true }).click();
  const prompt = await page.locator("main, body").first().innerText();
  const answer = prompt.includes("りんご") ? "apple" : "book";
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

  // 手書きかキーボードかに関係なく、問題の形（B）で記録される
  await page.getByRole("button", { name: "英単語のホームへ" }).click();
  await page.getByRole("link", { name: "統計" }).click();
  await page.getByRole("tab", { name: "モードごと" }).click();
  await expect(
    page.getByRole("cell", { name: "B 和訳つきの空欄に入る英単語を書く" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: /前の形/ })).toHaveCount(0);
});

/** 紙面の答えの場所に、ペンで線を引く（合成した Pointer Events） */
async function drawInBox(page: Page, index: number) {
  const box = page.getByTestId("answer-box").nth(index);
  await box.scrollIntoViewIfNeeded();
  const r = (await box.boundingBox())!;
  await page.getByLabel("紙面の手書き").evaluate(
    (c, r) => {
      const ev = (type: string, x: number) =>
        c.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 7,
            pointerType: "pen",
            clientX: r.x + r.width * x,
            clientY: r.y + r.height * 0.5,
            bubbles: true,
            cancelable: true,
          }),
        );
      ev("pointerdown", 0.2);
      for (let i = 1; i <= 6; i++) ev("pointermove", 0.2 + i * 0.1);
      ev("pointerup", 0.8);
    },
    { x: r.x, y: r.y, width: r.width, height: r.height },
  );
}

test("紙の小テスト: 紙面を拡大して直接書き、PDF を出し、問題ごとに採点して記録する", async ({
  page,
}) => {
  await setRange(page, 1, 30);
  await page
    .getByRole("button", { name: /^小テストの10問を紙面に書く/ })
    .click();
  await expect(page).toHaveURL(/#\/en\/sheet$/);
  await expect(page.getByTestId("answer-box")).toHaveCount(10);
  await expect(page.getByTestId("sheet-page")).toContainText("COCET 小テスト");

  // 拡大・縮小
  await expect(page.getByTestId("zoom")).toHaveText("100%");
  const before = (await page.getByTestId("sheet-page").boundingBox())!.width;
  await page.getByRole("button", { name: "拡大" }).click();
  await expect(page.getByTestId("zoom")).toHaveText("125%");
  await expect
    .poll(
      async () => (await page.getByTestId("sheet-page").boundingBox())!.width,
    )
    .toBeGreaterThan(before * 1.2);

  // 問題の PDF
  await page.getByLabel("PDF").click();
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "問題をダウンロード" }).click(),
  ]);
  expect(dl.suggestedFilename()).toMatch(/^cocet-quiz-\d{8}-questions\.pdf$/);
  const head = await new Promise<string>((resolve, reject) => {
    void dl.createReadStream().then((st) => {
      let s = "";
      st.on("data", (c: Buffer) => (s += c.toString("latin1")));
      st.on("end", () => resolve(s.slice(0, 8)));
      st.on("error", reject);
    });
  });
  expect(head).toBe("%PDF-1.4");

  // 1問目以外に書く。採点へ進むと1問目が未記入と出る
  for (let i = 1; i < 10; i++) await drawInBox(page, i);
  await page.getByRole("button", { name: "採点へ進む" }).click();
  await expect(page.getByRole("dialog")).toContainText("1問目");
  await page.getByRole("button", { name: "戻って書く" }).click();
  await drawInBox(page, 0);

  // 中断して再開しても、書いたものは残る
  await page.getByRole("button", { name: "中断" }).click();
  await page.getByRole("button", { name: "あとで再開" }).click();
  await expect(page.getByText("途中のテスト（10 問）")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "続きから再開する" }).click();
  await expect(page).toHaveURL(/#\/en\/sheet$/);
  await expect
    .poll(() => inkPixels(page, '[aria-label="紙面の手書き"]'))
    .toBeGreaterThan(0);

  await page.getByRole("button", { name: "採点へ進む" }).click();
  await expect(page.getByRole("heading", { name: "自己採点" })).toBeVisible();
  await expect(page.getByTestId("sheet-crop")).toBeVisible();
  await page.getByRole("button", { name: /紙面全体/ }).click();
  await expect(page.getByTestId("sheet-whole")).toBeVisible();
  await page.getByRole("button", { name: "この問題だけ見る" }).click();
  for (let i = 0; i < 10; i++)
    await page
      .getByRole("button", { name: i < 7 ? "正解（○）" : "不正解（×）" })
      .click();
  await page.getByRole("button", { name: "採点を確定" }).click();
  await expect(page.getByTestId("score")).toHaveText(/7\s*\/\s*10/);
  await expect(page.getByText(/^小テストの10問を紙面に書く/)).toBeVisible();
});

test("紙の小テスト: 拡大・縮小はバーとボタンで、真ん中の場所が動かない。ピンチ・Ctrl＋ホイールでは変わらない", async ({
  page,
}) => {
  await setRange(page, 1, 30);
  await page
    .getByRole("button", { name: /^小テストの10問を紙面に書く/ })
    .click();
  await expect(page.getByTestId("answer-box")).toHaveCount(10);
  const sheetPage = page.getByTestId("sheet-page");
  const scroller = page.getByTestId("sheet-scroller");
  const zoom = page.getByTestId("zoom");
  await expect(zoom).toHaveText("100%");
  const before = (await sheetPage.boundingBox())!;
  const view = (await scroller.boundingBox())!;
  const cx = view.x + view.width / 2;
  const cy = view.y + view.height / 2;
  // 見えている所の真ん中にある紙面の場所（紙の幅を 1 とする割合）
  const at = (r: { x: number; y: number; width: number }) => ({
    x: (cx - r.x) / r.width,
    y: (cy - r.y) / r.width,
  });
  const anchor = at(before);

  // バーを右端へ（500%）、真ん中の場所はそのまま
  const slider = page.getByTestId("zoom-slider");
  await slider.fill("100");
  await expect(zoom).toHaveText("500%");
  await expect
    .poll(async () => (await sheetPage.boundingBox())!.width)
    .toBeCloseTo(before.width * 5, 0);
  const big = at((await sheetPage.boundingBox())!);
  expect(Math.abs(big.x - anchor.x)).toBeLessThan(0.01);
  expect(Math.abs(big.y - anchor.y)).toBeLessThan(0.01);
  await expect(page.getByRole("button", { name: "拡大" })).toBeDisabled();

  // −ボタンは 25% ずつ、「幅に合わせる」で 100% に戻る
  await page.getByRole("button", { name: "縮小" }).click();
  await expect(zoom).toHaveText("475%");
  await page.getByRole("button", { name: "幅に合わせる" }).click();
  await expect(zoom).toHaveText("100%");

  // Ctrl＋ホイール（トラックパッドのピンチ）では変わらず、ページも拡大されない
  await page.mouse.move(cx, cy);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -300);
  await page.keyboard.up("Control");
  await page.waitForTimeout(200);
  await expect(zoom).toHaveText("100%");
  expect(
    await page.evaluate(() => window.visualViewport?.scale ?? 1),
  ).toBeCloseTo(1, 5);
});

test("紙の小テスト: 2本指は紙面を動かすだけで、拡大・縮小はしない", async ({
  page,
}) => {
  await setRange(page, 1, 30);
  await page
    .getByRole("button", { name: /^小テストの10問を紙面に書く/ })
    .click();
  await expect(page.getByTestId("answer-box")).toHaveCount(10);
  const scroller = page.getByTestId("sheet-scroller");
  const ink = page.getByLabel("紙面の手書き");
  await page.getByRole("button", { name: "拡大" }).click();
  await page.getByRole("button", { name: "拡大" }).click();
  await expect(page.getByTestId("zoom")).toHaveText("150%");
  const start = await scroller.evaluate((el) => ({
    x: el.scrollLeft,
    y: el.scrollTop,
  }));
  const view = (await scroller.boundingBox())!;
  const cx = view.x + view.width / 2;
  const cy = view.y + view.height / 2;

  const touch = (type: string, id: number, x: number, y: number) =>
    ink.evaluate(
      (c, a) =>
        c.dispatchEvent(
          new PointerEvent(a.type, {
            pointerId: a.id,
            pointerType: "touch",
            isPrimary: a.id === 1,
            clientX: a.x,
            clientY: a.y,
            bubbles: true,
            cancelable: true,
          }),
        ),
      { type, id, x, y },
    );
  // 2本の指を広げながら、左上へ 60px 動かす
  await touch("pointerdown", 1, cx - 40, cy);
  await touch("pointerdown", 2, cx + 40, cy);
  for (let i = 1; i <= 6; i++) {
    await touch("pointermove", 1, cx - 40 - i * 20, cy - i * 10);
    await touch("pointermove", 2, cx + 40, cy - i * 10);
  }
  await touch("pointerup", 2, cx + 40, cy - 60);
  await touch("pointerup", 1, cx - 160, cy - 60);

  await expect(page.getByTestId("zoom")).toHaveText("150%");
  const end = await scroller.evaluate((el) => ({
    x: el.scrollLeft,
    y: el.scrollTop,
  }));
  // 指の中心は左へ 60px・上へ 60px 動いたので、紙面は右下へスクロールする
  expect(end.x - start.x).toBeCloseTo(60, 0);
  expect(end.y - start.y).toBeCloseTo(60, 0);
  // 2本指では線を書かない
  expect(await inkPixels(page, '[aria-label="紙面の手書き"]')).toBe(0);
});
