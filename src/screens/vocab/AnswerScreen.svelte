<script lang="ts">
  import Dialog from "../../components/Dialog.svelte";
  import GradingFrame from "../../components/GradingFrame.svelte";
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
  import { vocabQuiz } from "../../state/vocab/quiz.svelte";
  import ToolBar from "../../components/ToolBar.svelte";
  import QuizNav from "../../components/QuizNav.svelte";
  import QuizTop from "../../components/QuizTop.svelte";
  import { slideOnChange } from "../../components/motion";
  import {
    fitAboveKeyboard,
    keepInputFocus,
  } from "../../components/soft-keyboard";
  import TestPrompt from "./TestPrompt.svelte";
  import CorrectAnswer from "./CorrectAnswer.svelte";
  import OwnAnswer from "./OwnAnswer.svelte";

  /**
   * 英単語のテスト（仕様書 13.4）。問題の形は A 語群から選んで書く・B 和訳つきの穴埋め・C 太字の意味。
   * 1問ずつ「手書き」か「キーボード」を選べる。
   * 手書きの欄は横長で、英単語を書く A・B は英語ノートの4本線を引く。太さは横長の欄に合わせて細くする。
   */
  const PEN_SCALE = 0.5;

  let tool = $state<Tool>("pen");
  let blankList = $state<number[]>([]);
  let confirmBlank = $state(false);
  let confirmQuit = $state(false);

  const quiz = $derived(vocabQuiz.quiz);
  const index = $derived(quiz?.index ?? 0);
  const total = $derived(quiz?.questionIds.length ?? 0);
  const word = $derived(
    quiz ? vocabWords.get(quiz.questionIds[index] ?? "") : undefined,
  );
  const ops = $derived(vocabQuiz.inks[index] ?? []);
  let redoStacks = $state.raw<Record<number, Op[]>>({});
  const redo = $derived(redoStacks[index] ?? []);
  const isLast = $derived(index === total - 1);
  const method = $derived(vocabQuiz.methods[index] ?? "ink");
  const kind = $derived(vocabQuiz.kindAt(index));
  const choiceWords = $derived(
    (vocabQuiz.choices[index] ?? [])
      .map((n) => vocabWords.get(n))
      .filter((w) => w !== undefined),
  );
  let input: HTMLInputElement | undefined = $state();
  let promptBox: HTMLElement | undefined = $state();
  // 1問ずつ採点する回: 答え合わせをした問題は、その場で採点の画面にする
  const each = $derived(vocabQuiz.each);
  const revealed = $derived(vocabQuiz.revealedAt(index));
  // 「分からない」を押した問題は、すぐ正しい答えを見せる（まとめて採点の回も）
  const gaveUp = $derived(vocabQuiz.gaveUpAt(index));
  const showAnswer = $derived(revealed || gaveUp);
  let box = $state({ w: 0, h: 0 });
  const inkWidth = $derived(
    Math.max(200, Math.min(box.w, (box.h * 0.9) / ENGLISH_ASPECT, 900)),
  );

  // キーボードのときは、問題が変わるたびに入力欄にカーソルを置く
  $effect(() => {
    void index;
    if (promptBox) promptBox.scrollTop = 0;
    if (method === "type" && !showAnswer)
      void tick().then(() => input?.focus());
  });

  /** 入力欄のキー: Enter で進む、↑↓ で前・次の問題（←→ は文字の間の移動に使う） */
  function onInputKey(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      vocabQuiz.goTo(index + (e.key === "ArrowUp" ? -1 : 1));
      return;
    }
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (each) vocabQuiz.reveal(index);
    else if (isLast) void toGrading();
    else vocabQuiz.goTo(index + 1);
  }

  function setInk(next: Op[], nextRedo: Op[] = []) {
    vocabQuiz.setInk(index, next);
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
    if (vocabQuiz.route !== "en/write") router.go(vocabQuiz.route, true);
  });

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
    // 答え合わせ中のキーは GradingFrame が受ける
    if (showAnswer) return;
    if (shouldIgnoreKey(e, { allowModifiers: true })) return;
    const shortcut = inkShortcut(e);
    if (shortcut) {
      e.preventDefault();
      if (shortcut === "undo") undoInk();
      else redoInk();
    } else if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    } else if (e.key === "ArrowRight") vocabQuiz.goTo(index + 1);
    else if (e.key === "ArrowLeft") vocabQuiz.goTo(index - 1);
    else if (e.key === "e") tool = tool === "pen" ? "eraser" : "pen";
    else if (e.key === "Enter" && each) {
      // 1問ずつ採点: Enter で答え合わせ
      e.preventDefault();
      vocabQuiz.reveal(index);
    }
  }
</script>

<svelte:window onkeydown={onKey} />

{#if quiz && word && showAnswer}
  <GradingFrame
    quiz={vocabQuiz}
    step={each}
    peek={!each}
    onfinish={() => toGrading()}
    onquit={() => (confirmQuit = true)}
    onconfirmed={() => router.go("en/result")}
    class="mx-auto max-w-5xl"
  >
    <CorrectAnswer {word} {kind} choices={choiceWords} />
    <div
      class="flex min-h-0 flex-1 flex-col items-center justify-center"
      bind:clientWidth={box.w}
      bind:clientHeight={box.h}
    >
      <OwnAnswer {index} width={inkWidth} />
    </div>
  </GradingFrame>
{:else if quiz && word}
  <div
    use:fitAboveKeyboard
    class="group mx-auto flex h-dvh max-w-5xl flex-col gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] data-keyboard:gap-2 data-keyboard:pb-2"
  >
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div class="min-w-64 flex-1 group-data-keyboard:min-w-32">
        <QuizTop
          onquit={() => (confirmQuit = true)}
          current={index + 1}
          {total}
          sub="No.{word.n}"
        />
      </div>
      <div
        class="flex shrink-0 rounded-xl border border-stone-300 bg-white p-1"
        role="group"
        aria-label="答え方"
      >
        {#each [["ink", "手書き"], ["type", "キーボード"]] as const as [m, label] (m)}
          <button
            class="min-h-10 press rounded-lg px-3 text-base {method === m
              ? 'bg-stone-900 font-bold text-white'
              : 'text-stone-700'}"
            aria-pressed={method === m}
            onclick={() => vocabQuiz.setMethod(index, m)}>{label}</button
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

    <!-- 画面のキーボードが出て狭いときは、指示文などを隠し、それでも入らなければ中でスクロールする -->
    <div
      bind:this={promptBox}
      class="animate-fade group-data-keyboard:min-h-0 group-data-keyboard:overflow-x-hidden group-data-keyboard:overflow-y-auto"
      use:slideOnChange={index}
    >
      <TestPrompt {word} {kind} choices={choiceWords} {method} />
    </div>

    {#if method === "type"}
      <div
        class="flex min-h-0 flex-1 flex-col gap-2 group-data-keyboard:flex-[1_0_auto]"
      >
        <input
          bind:this={input}
          value={vocabQuiz.typed[index] ?? ""}
          oninput={(e) => vocabQuiz.setTyped(index, e.currentTarget.value)}
          onkeydown={onInputKey}
          type="text"
          lang={kind === "tmean" ? "ja" : "en"}
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          enterkeyhint={isLast || each ? "done" : "next"}
          placeholder={kind === "tmean" ? "意味を日本語で入力" : "英単語を入力"}
          aria-label="{index + 1}問目の答え"
          class="min-h-16 rounded-xl border-2 border-stone-900 bg-white px-4 text-3xl group-data-keyboard:min-h-14"
        />
        <p class="text-sm text-stone-500 group-data-keyboard:hidden">
          {#if each}
            Enter で答え合わせ。{kind === "tmean"
              ? "訳と同じ言葉なら、自動で○が付きます。"
              : "打った答えは、自動で○×が付きます。"}
          {:else}
            Enter で次の問題へ。{kind === "tmean"
              ? "訳と同じ言葉なら、採点に進むと自動で○が付きます。"
              : "打った答えは、採点に進むと自動で○×が付きます。"}
          {/if}
          {#if index > 0}↑ キーで前の問題に戻れます。{/if}
        </p>
      </div>
    {:else}
      <div class="min-h-0 flex-1">
        {#key index}
          <HandwritingCanvas
            {ops}
            {tool}
            aspect={ENGLISH_ASPECT}
            align="top"
            guide={kind === "tmean" ? null : "english"}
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

    <div use:keepInputFocus>
      <QuizNav
        onprev={() => vocabQuiz.goTo(index - 1)}
        prevDisabled={index === 0}
        ondontknow={() => vocabQuiz.giveUp(index)}
        main={each
          ? { label: "答え合わせ", onclick: () => vocabQuiz.reveal(index) }
          : isLast
            ? { label: "採点へ進む", onclick: () => toGrading() }
            : {
                label: "次",
                aria: "次の問題",
                arrow: true,
                onclick: () => vocabQuiz.goTo(index + 1),
              }}
      />
    </div>
    {#if vocabQuiz.saveError}
      <p class="text-sm text-red-700" role="alert">
        保存できませんでした: {vocabQuiz.saveError}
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
        vocabQuiz.goTo(blankList[0] ?? 0);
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
