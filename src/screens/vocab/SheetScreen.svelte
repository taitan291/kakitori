<script lang="ts">
  import { tick } from "svelte";
  import Dialog from "../../components/Dialog.svelte";
  import Icon from "../../components/Icon.svelte";
  import ToolBar from "../../components/ToolBar.svelte";
  import { btn } from "../../components/buttons";
  import { inkShortcut, shouldIgnoreKey } from "../../components/keys";
  import SheetInk from "../../handwriting/SheetInk.svelte";
  import {
    ERASER_WIDTH,
    PEN_WIDTHS,
    canUndo,
    clearAll,
    redoStep,
    undoStep,
    type Op,
    type Tool,
  } from "../../handwriting/strokes";
  import { router } from "../../state/router.svelte";
  import { settings } from "../../state/settings.svelte";
  import { vocabQuiz } from "../../state/vocab/quiz.svelte";
  import SheetPaper from "./SheetPaper.svelte";
  import { downloadBytes, sheetPdf } from "./sheet-render";
  import { sheetFileName } from "./sheet-make";

  /**
   * 紙の小テスト（仕様書 13.4.1）。PDF ビューアーのように紙面を拡大・縮小・移動でき、紙面に直接書く。
   * 2本指で拡大・縮小、「移動」の道具（または設定の「ペンだけで書く」のときの指）で動かす。
   * PDF（問題だけ / 書き込みつき）をダウンロードできる。
   */
  /** 紙面の太さは紙の幅に対する割合なので、1問ずつの欄より細くする */
  const PEN_SCALE = 0.2;
  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 5;

  let tool = $state<Tool>("pen");
  let hand = $state(false);
  let zoom = $state(1);
  let fitWidth = $state(0);
  let scroller: HTMLDivElement | undefined = $state();
  let redo = $state.raw<Op[]>([]);
  let blankList = $state<number[]>([]);
  let confirmBlank = $state(false);
  let confirmQuit = $state(false);
  let pdfBusy = $state(false);
  let menuOpen = $state(false);
  let pdfError = $state("");

  const sheet = $derived(vocabQuiz.sheet);
  const ops = $derived(vocabQuiz.pageInk);
  const total = $derived(vocabQuiz.quiz?.questionIds.length ?? 0);
  const size = $derived(Math.max(200, fitWidth * zoom));

  $effect(() => {
    if (vocabQuiz.route !== "en/sheet") router.go(vocabQuiz.route, true);
  });

  // 「幅に合わせる」の大きさ（紙面の外に少し余白）
  $effect(() => {
    const el = scroller;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      fitWidth = Math.min(el.clientWidth - 16, 1100);
    });
    ro.observe(el);
    return () => ro.disconnect();
  });

  function setInk(next: Op[], nextRedo: Op[] = []) {
    vocabQuiz.setPageInk(next);
    redo = nextRedo;
  }
  function undoInk() {
    const h = undoStep(ops, redo);
    setInk(h.ops, h.redo);
  }
  function redoInk() {
    const h = redoStep(ops, redo);
    setInk(h.ops, h.redo);
  }

  let page: HTMLDivElement | undefined = $state();
  /**
   * 指で拡大・縮小している間は、紙面を描き直さずに CSS の変形（transform）だけで見せる。
   * 指を離したら新しい大きさで1回だけ描き直す（PDF ビューアーと同じやり方）。
   * a は紙面の左上が見える位置（スクロールする枠の左上から）、b は変形しないときの位置、
   * s は今の大きさに対する倍率
   */
  type Live = { ax: number; ay: number; bx: number; by: number; s: number };
  let live = $state<Live | null>(null);
  let liveCenter = { x: 0, y: 0 };
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;

  /** 紙面の左上が、スクロールする枠のどこに見えているか */
  function pageOrigin() {
    const el = scroller;
    const pg = page;
    if (!el || !pg) return null;
    const r = el.getBoundingClientRect();
    const pr = pg.getBoundingClientRect();
    return { r, ax: pr.left - r.left, ay: pr.top - r.top };
  }

  function beginLive(cx: number, cy: number) {
    const o = pageOrigin();
    if (!o) return;
    if (!live) live = { ax: o.ax, ay: o.ay, bx: o.ax, by: o.ay, s: 1 };
    liveCenter = { x: cx - o.r.left, y: cy - o.r.top };
  }

  /** ratio 倍にしながら、指の中心を (cx, cy) に動かす */
  function updateLive(ratio: number, cx: number, cy: number) {
    const el = scroller;
    if (!live || !el) return;
    const r = el.getBoundingClientRect();
    const c = { x: cx - r.left, y: cy - r.top };
    const s =
      Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * live.s * ratio)) / zoom;
    const k = s / live.s;
    live = {
      ...live,
      ax: c.x + k * (live.ax - liveCenter.x),
      ay: c.y + k * (live.ay - liveCenter.y),
      s,
    };
    liveCenter = c;
  }

  /** 変形で見せていた大きさを確定して描き直し、同じ場所が見えるようにスクロールを合わせる */
  async function commitLive() {
    const l = live;
    const el = scroller;
    if (!l || !el) {
      live = null;
      return;
    }
    zoom = zoom * l.s;
    live = null;
    await tick();
    const o = pageOrigin();
    if (!o) return;
    // 確定後の紙面の左上（スクロール 0 のとき）から、見せたい位置までスクロールする
    el.scrollLeft += o.ax - l.ax;
    el.scrollTop += o.ay - l.ay;
  }

  /** ボタン・キーで拡大・縮小する。cx・cy（画面の座標）の場所が動かないようにする */
  async function zoomTo(next: number, cx?: number, cy?: number) {
    const el = scroller;
    if (!el || live) return;
    const r = el.getBoundingClientRect();
    const x = cx ?? r.left + r.width / 2;
    const y = cy ?? r.top + r.height / 2;
    beginLive(x, y);
    updateLive(next / zoom, x, y);
    await commitLive();
  }

  const gestures = {
    getPanMode: () => hand,
    onPan: (dx: number, dy: number) => {
      if (!scroller) return;
      scroller.scrollLeft += dx;
      scroller.scrollTop += dy;
    },
    onPinchStart: (cx: number, cy: number) => beginLive(cx, cy),
    onPinch: (ratio: number, cx: number, cy: number) =>
      updateLive(ratio, cx, cy),
    onPinchEnd: () => void commitLive(),
    onCancel: () => {},
  };

  function onWheel(e: WheelEvent) {
    // トラックパッドのピンチ・Ctrl＋ホイールで拡大・縮小（止まったら描き直す）
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (!live) beginLive(e.clientX, e.clientY);
    updateLive(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => void commitLive(), 150);
  }

  async function download(withInk: boolean) {
    if (!sheet || pdfBusy) return;
    pdfBusy = true;
    pdfError = "";
    menuOpen = false;
    try {
      const bytes = await sheetPdf(sheet, withInk ? { ink: ops } : {});
      downloadBytes(bytes, sheetFileName(withInk ? "written" : "questions"));
    } catch (e) {
      pdfError = `PDF を作れませんでした: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      pdfBusy = false;
    }
  }

  async function toGrading(force = false) {
    const blanks = vocabQuiz.blanks();
    if (blanks.length && !force) {
      blankList = blanks;
      confirmBlank = true;
      return;
    }
    confirmBlank = false;
    await vocabQuiz.finish();
    router.go("en/grade");
  }

  function onKey(e: KeyboardEvent) {
    if (shouldIgnoreKey(e, { allowModifiers: true })) return;
    const shortcut = inkShortcut(e);
    if (shortcut) {
      e.preventDefault();
      if (shortcut === "undo") undoInk();
      else redoInk();
    } else if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    } else if (e.key === "e") {
      hand = false;
      tool = tool === "pen" ? "eraser" : "pen";
    } else if (e.key === "h") hand = !hand;
    else if (e.key === "+" || e.key === "=") void zoomTo(zoom * 1.25);
    else if (e.key === "-") void zoomTo(zoom / 1.25);
    else if (e.key === "0") void zoomTo(1);
  }

  /** 変形の間、紙面の左上を a に、倍率 s で見せる（変形しないときの位置からのずれ） */
  function liveTransform(l: Live) {
    return `translate(${l.ax - l.bx}px, ${l.ay - l.by}px) scale(${l.s})`;
  }

  const zoomBtn =
    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-stone-300 bg-white disabled:opacity-40";
</script>

<svelte:window onkeydown={onKey} />

{#if vocabQuiz.quiz && sheet}
  <div
    class="flex h-dvh flex-col gap-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
  >
    <!-- 1段目: 中断・拡大縮小・PDF・採点へ。2段目: 道具（スマホでも1行に収まるように） -->
    <div class="flex items-center gap-1.5 px-2 sm:gap-2 sm:px-3">
      <button
        class="{btn.small} shrink-0 px-2 whitespace-nowrap"
        onclick={() => (confirmQuit = true)}>中断</button
      >
      <span class="font-bold max-md:hidden">小テスト {total}問</span>
      <button
        class={zoomBtn}
        aria-label="縮小"
        disabled={zoom <= MIN_ZOOM}
        onclick={() => zoomTo(zoom / 1.25)}><Icon name="zoomOut" /></button
      >
      <span
        class="w-11 text-center text-sm tabular-nums sm:w-14 sm:text-base"
        data-testid="zoom">{Math.round(zoom * (live?.s ?? 1) * 100)}%</span
      >
      <button
        class={zoomBtn}
        aria-label="拡大"
        disabled={zoom >= MAX_ZOOM}
        onclick={() => zoomTo(zoom * 1.25)}><Icon name="zoomIn" /></button
      >
      <button
        class="{zoomBtn} gap-1 px-2"
        aria-label="幅に合わせる"
        onclick={() => zoomTo(1)}
        ><Icon name="fitWidth" /><span class="text-sm max-lg:hidden"
          >幅に合わせる</span
        ></button
      >
      <details class="relative" bind:open={menuOpen}>
        <summary
          class="{zoomBtn} cursor-pointer list-none gap-1 px-2 [&::-webkit-details-marker]:hidden"
          aria-label="PDF"
          ><Icon name="pdf" /><span class="text-sm max-sm:hidden">PDF</span
          ></summary
        >
        <div
          class="absolute left-0 z-20 mt-1 grid w-60 gap-1 rounded-xl border border-stone-300 bg-white p-2 shadow-lg max-sm:-left-24"
        >
          <button
            class={btn.small}
            disabled={pdfBusy}
            onclick={() => download(false)}>問題をダウンロード</button
          >
          <button
            class={btn.small}
            disabled={pdfBusy}
            onclick={() => download(true)}>書き込みつきでダウンロード</button
          >
          {#if ops.length === 0}
            <button
              class="mt-1 border-t border-stone-200 pt-2 text-sm text-stone-600 underline"
              onclick={() => vocabQuiz.useCards()}
              >紙面ではなく1問ずつの画面で解く</button
            >
          {/if}
        </div>
      </details>
      <span class="flex-1"></span>
      <button
        class="inline-flex min-h-11 items-center rounded-lg bg-stone-900 px-3 font-bold whitespace-nowrap text-white"
        aria-label="採点へ進む"
        onclick={() => toGrading()}
        >採点へ<span class="max-sm:hidden">進む</span></button
      >
    </div>
    <div class="px-2 sm:px-3">
      <ToolBar
        tool={hand ? "pen" : tool}
        canUndo={canUndo(ops)}
        canRedo={redo.length > 0}
        onTool={(t) => {
          tool = t;
          hand = false;
        }}
        onUndo={undoInk}
        onRedo={redoInk}
        onClear={() => setInk(clearAll(ops))}
        hand={{ on: hand, toggle: () => (hand = !hand) }}
      />
    </div>
    {#if pdfError}<p class="px-3 text-sm text-red-700" role="alert">
        {pdfError}
      </p>{/if}
    {#if vocabQuiz.saveError}
      <p class="px-3 text-sm text-red-700" role="alert">
        保存できませんでした: {vocabQuiz.saveError}
      </p>
    {/if}

    <div
      bind:this={scroller}
      class="min-h-0 flex-1 overflow-auto bg-stone-200 p-2"
      onwheel={onWheel}
      data-testid="sheet-scroller"
    >
      {#if fitWidth > 0}
        <div
          bind:this={page}
          class="relative mx-auto origin-top-left bg-white shadow-md"
          style:transform={live ? liveTransform(live) : undefined}
          style:will-change={live ? "transform" : undefined}
          style:width="{size}px"
          style:height="{size * sheet.height}px"
          data-testid="sheet-page"
        >
          <SheetPaper layout={sheet} />
          <!-- 答えを書く場所（見えない。自動テストで場所を知るため） -->
          {#each sheet.answers as r, i (i)}
            <div
              class="pointer-events-none absolute"
              style:left="{r.x * size}px"
              style:top="{r.y * size}px"
              style:width="{r.w * size}px"
              style:height="{r.h * size}px"
              data-testid="answer-box"
              data-index={i}
              aria-hidden="true"
            ></div>
          {/each}
          {#key sheet}
            <SheetInk
              {ops}
              {size}
              aspect={sheet.height}
              tool={hand ? "pen" : tool}
              width={(tool === "pen"
                ? PEN_WIDTHS[settings.value.penWidth]
                : ERASER_WIDTH) * PEN_SCALE}
              penOnly={settings.value.penOnly}
              {gestures}
              onchange={(o) => setInk(o)}
            />
          {/key}
        </div>
      {/if}
    </div>
  </div>
{/if}

<Dialog open={confirmBlank} title="書いていない問題があります">
  {blankList.map((i) => `${i + 1}問目`).join("、")} が未記入です。このまま採点に進みますか？
  {#snippet actions()}
    <button class={btn.secondary} onclick={() => (confirmBlank = false)}
      >戻って書く</button
    >
    <button class={btn.primary} onclick={() => toGrading(true)}
      >採点へ進む</button
    >
  {/snippet}
</Dialog>

<Dialog open={confirmQuit} title="中断しますか？">
  書いた内容は保存されているので、あとで続きから再開できます。破棄すると統計には記録されません。
  {#snippet actions()}
    <button class={btn.secondary} onclick={() => (confirmQuit = false)}
      >続ける</button
    >
    <button
      class={btn.danger}
      onclick={async () => {
        confirmQuit = false;
        await vocabQuiz.discard();
        router.go("en");
      }}>破棄する</button
    >
    <button
      class={btn.primary}
      onclick={async () => {
        confirmQuit = false;
        await vocabQuiz.suspend();
        router.go("en");
      }}>あとで再開</button
    >
  {/snippet}
</Dialog>
