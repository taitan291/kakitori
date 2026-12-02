<script lang="ts">
  import Dialog from "../../components/Dialog.svelte";
  import { btn } from "../../components/buttons";
  import { inkShortcut, shouldIgnoreKey } from "../../components/keys";
  import HandwritingCanvas from "../../handwriting/HandwritingCanvas.svelte";
  import { ENGLISH_ASPECT } from "../../handwriting/guides";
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
  import { tick } from "svelte";
  import { router } from "../../state/router.svelte";
  import { settings } from "../../state/settings.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { vocabWrite } from "../../state/vocab/write.svelte";
  import ToolBar from "../answer/ToolBar.svelte";
  import Meaning from "./Meaning.svelte";
  import Sentence from "./Sentence.svelte";

  /**
   * 英単語の書き取り（仕様書 13.4）。意味と、空欄にした例文を見て英単語を書く。
   * 1問ずつ「手書き」か「キーボード」を選べる。
   * 手書きの欄は横長で、英語ノートの4本線を引く。太さは横長の欄に合わせて細くする。
   */
  const PEN_SCALE = 0.5;

  let tool = $state<Tool>("pen");
  let blankList = $state<number[]>([]);
  let confirmBlank = $state(false);
  let confirmQuit = $state(false);

  const quiz = $derived(vocabWrite.quiz);
  const index = $derived(quiz?.index ?? 0);
  const total = $derived(quiz?.questionIds.length ?? 0);
  const word = $derived(
    quiz ? vocabWords.get(quiz.questionIds[index] ?? "") : undefined,
  );
  const ops = $derived(vocabWrite.inks[index] ?? []);
  let redoStacks = $state.raw<Record<number, Op[]>>({});
  const redo = $derived(redoStacks[index] ?? []);
  const isLast = $derived(index === total - 1);
  const method = $derived(vocabWrite.methods[index] ?? "ink");
  let input: HTMLInputElement | undefined = $state();

  // キーボードのときは、問題が変わるたびに入力欄にカーソルを置く
  $effect(() => {
    void index;
    if (method === "type") void tick().then(() => input?.focus());
  });

  function onInputKey(e: KeyboardEvent) {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    if (isLast) void toGrading();
    else vocabWrite.goTo(index + 1);
  }

  function setInk(next: Op[], nextRedo: Op[] = []) {
    vocabWrite.setInk(index, next);
    redoStacks = { ...redoStacks, [index]: nextRedo };
  }
  function undoInk() {
    const h = undoStep(ops, redo);
    setInk(h.ops, h.redo);
  }
  function redoInk() {
    const h = redoStep(ops, redo);
    setInk(h.ops, h.redo);
  }

  $effect(() => {
    if (vocabWrite.route !== "en/write") router.go(vocabWrite.route, true);
  });

  async function toGrading(force = false) {
    const blanks = vocabWrite.blanks();
    if (blanks.length && !force) {
      blankList = blanks;
      confirmBlank = true;
      return;
    }
    confirmBlank = false;
    await vocabWrite.finish();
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
    } else if (e.key === "ArrowRight") vocabWrite.goTo(index + 1);
    else if (e.key === "ArrowLeft") vocabWrite.goTo(index - 1);
    else if (e.key === "e") tool = tool === "pen" ? "eraser" : "pen";
  }
</script>

<svelte:window onkeydown={onKey} />

{#if quiz && word}
  <div
    class="mx-auto flex h-dvh max-w-5xl flex-col gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
  >
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div class="flex shrink-0 items-center gap-3">
        <button class={btn.small} onclick={() => (confirmQuit = true)}
          >中断</button
        >
        <span class="text-lg font-bold" data-testid="progress"
          >{index + 1} / {total}</span
        >
        <span class="text-sm text-stone-500">No.{word.n}</span>
      </div>
      <div
        class="flex shrink-0 rounded-xl border border-stone-300 bg-white p-1"
        role="group"
        aria-label="答え方"
      >
        {#each [["ink", "手書き"], ["type", "キーボード"]] as const as [m, label] (m)}
          <button
            class="min-h-10 rounded-lg px-3 text-base {method === m
              ? 'bg-stone-900 font-bold text-white'
              : 'text-stone-700'}"
            aria-pressed={method === m}
            onclick={() => vocabWrite.setMethod(index, m)}>{label}</button
          >
        {/each}
      </div>
      {#if method === "ink"}
        <div class="min-w-72 flex-1">
          <ToolBar
            {tool}
            canUndo={canUndo(ops)}
            canRedo={redo.length > 0}
            onTool={(t) => (tool = t)}
            onUndo={undoInk}
            onRedo={redoInk}
            onClear={() => setInk(clearAll(ops))}
          />
        </div>
      {/if}
    </div>

    <div class="rounded-2xl bg-white p-4">
      <p class="text-2xl font-bold md:text-3xl" data-testid="write-meaning">
        <Meaning ja={word.ja} />
      </p>
      <Sentence
        {word}
        show="blank"
        class="mt-2 [@media(max-height:500px)]:hidden"
      />
      <p class="mt-1 text-sm text-stone-500">
        この意味の英単語を{method === "type" ? "打ちましょう" : "書きましょう"}
      </p>
    </div>

    {#if method === "type"}
      <div class="flex min-h-0 flex-1 flex-col gap-2">
        <input
          bind:this={input}
          value={vocabWrite.typed[index] ?? ""}
          oninput={(e) => vocabWrite.setTyped(index, e.currentTarget.value)}
          onkeydown={onInputKey}
          type="text"
          lang="en"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          enterkeyhint={isLast ? "done" : "next"}
          placeholder="英単語を入力"
          aria-label="{index + 1}問目の答え"
          class="min-h-16 rounded-xl border-2 border-stone-900 bg-white px-4 text-3xl"
        />
        <p class="text-sm text-stone-500">
          Enter で次の問題へ。打った答えは、採点に進むと自動で○×が付きます。
        </p>
      </div>
    {:else}
      <div class="min-h-0 flex-1">
        {#key index}
          <HandwritingCanvas
            {ops}
            {tool}
            aspect={ENGLISH_ASPECT}
            guide="english"
            width={(tool === "pen"
              ? PEN_WIDTHS[settings.value.penWidth]
              : ERASER_WIDTH) * PEN_SCALE}
            penOnly={settings.value.penOnly}
            onchange={(o) => setInk(o)}
            label="{index + 1}問目の手書き欄"
          />
        {/key}
      </div>
    {/if}

    <div class="flex items-center justify-between gap-2">
      <button
        class={btn.secondary}
        disabled={index === 0}
        onclick={() => vocabWrite.goTo(index - 1)}>前の問題</button
      >
      {#if isLast}
        <button class={btn.primary} onclick={() => toGrading()}
          >採点へ進む</button
        >
      {:else}
        <button class={btn.primary} onclick={() => vocabWrite.goTo(index + 1)}
          >次の問題</button
        >
      {/if}
    </div>
    {#if vocabWrite.saveError}
      <p class="text-sm text-red-700" role="alert">
        保存できませんでした: {vocabWrite.saveError}
      </p>
    {/if}
  </div>
{/if}

<Dialog open={confirmBlank} title="書いていない問題があります">
  {blankList.map((i) => `${i + 1}問目`).join("、")} が未記入です。このまま採点に進みますか？
  {#snippet actions()}
    <button
      class={btn.secondary}
      onclick={() => {
        confirmBlank = false;
        vocabWrite.goTo(blankList[0] ?? 0);
      }}>戻って書く</button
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
        await vocabWrite.discard();
        router.go("en");
      }}>破棄する</button
    >
    <button
      class={btn.primary}
      onclick={async () => {
        confirmQuit = false;
        await vocabWrite.suspend();
        router.go("en");
      }}>あとで再開</button
    >
  {/snippet}
</Dialog>
