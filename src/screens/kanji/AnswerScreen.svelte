<script lang="ts">
  import Dialog from "../../components/Dialog.svelte";
  import GradingFrame from "../../components/GradingFrame.svelte";
  import FuruText from "./FuruText.svelte";
  import GradingCard from "./GradingCard.svelte";
  import AnswerLayout from "../../components/layout/AnswerLayout.svelte";
  import { btn } from "../../components/buttons";
  import { inkShortcut, shouldIgnoreKey } from "../../components/keys";
  import HandwritingCanvas from "../../handwriting/HandwritingCanvas.svelte";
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
  import { kanjiQuiz } from "../../state/kanji/quiz.svelte";
  import { questions } from "../../state/kanji/questions.svelte";
  import { router } from "../../state/router.svelte";
  import { settings } from "../../state/settings.svelte";
  import ToolBar from "../../components/ToolBar.svelte";

  let tool = $state<Tool>("pen");
  let blankList = $state<number[]>([]);
  let confirmBlank = $state(false);
  let confirmQuit = $state(false);

  const quiz = $derived(kanjiQuiz.quiz);
  const index = $derived(quiz?.index ?? 0);
  const total = $derived(quiz?.questionIds.length ?? 0);
  const question = $derived(
    quiz ? questions.get(quiz.questionIds[index] ?? "") : undefined,
  );
  const ops = $derived(kanjiQuiz.inks[index] ?? []);
  // 問題ごとの「やり直し」の列（画面を離れたら消える）
  let redoStacks = $state.raw<Record<number, Op[]>>({});
  const redo = $derived(redoStacks[index] ?? []);

  function setInk(next: Op[], nextRedo: Op[] = []) {
    kanjiQuiz.setInk(index, next);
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
  const isLast = $derived(index === total - 1);
  // 1問ずつ採点する回: 答え合わせをした問題は、その場で採点の画面にする
  const each = $derived(kanjiQuiz.each);
  const revealed = $derived(kanjiQuiz.revealedAt(index));
  // 「分からない」を押した問題は、すぐ正しい答えを見せる（まとめて採点の回も）
  const gaveUp = $derived(kanjiQuiz.gaveUpAt(index));
  const showAnswer = $derived(revealed || gaveUp);

  $effect(() => {
    // 回の状態と合わない画面に来たら、合う画面へ移す
    if (kanjiQuiz.route !== "answer") router.go(kanjiQuiz.route, true);
  });

  async function toGrading(force = false) {
    const blanks = kanjiQuiz.blanks();
    if (blanks.length && !force) {
      blankList = blanks;
      confirmBlank = true;
      return;
    }
    confirmBlank = false;
    await kanjiQuiz.finish();
    router.go("grading");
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
    } else if (e.key === "ArrowRight") kanjiQuiz.goTo(index + 1);
    else if (e.key === "ArrowLeft") kanjiQuiz.goTo(index - 1);
    else if (e.key === "e") tool = tool === "pen" ? "eraser" : "pen";
    else if (e.key === "Enter" && each) {
      // 1問ずつ採点: Enter で答え合わせ
      e.preventDefault();
      kanjiQuiz.reveal(index);
    }
  }
  // 下の3つのボタン（前の問題・分からない・次）。スマホでも1行に収める
  const navBtn = "px-1! text-base! whitespace-nowrap sm:text-lg!";
</script>

<svelte:window onkeydown={onKey} />

{#if quiz && question && showAnswer}
  <GradingFrame
    quiz={kanjiQuiz}
    step={each}
    peek={!each}
    onfinish={() => toGrading()}
    onquit={() => (confirmQuit = true)}
    onconfirmed={() => router.go("result")}
  >
    <GradingCard {question} {ops} />
  </GradingFrame>
{:else if quiz && question}
  <AnswerLayout>
    {#snippet header()}
      <div class="flex items-center gap-3">
        <button class={btn.small} onclick={() => (confirmQuit = true)}
          >中断</button
        >
        <span class="text-lg font-bold" data-testid="progress"
          >{index + 1} / {total}</span
        >
        <span class="text-sm text-stone-500"
          >第{question.round}回 {question.number}番</span
        >
      </div>
    {/snippet}
    {#snippet tools()}
      <ToolBar
        {tool}
        canUndo={canUndo(ops)}
        canRedo={redo.length > 0}
        onTool={(t) => (tool = t)}
        onUndo={undoInk}
        onRedo={redoInk}
        onClear={() => setInk(clearAll(ops))}
      />
    {/snippet}
    {#snippet text()}
      <div class="flex h-full flex-col gap-2 rounded-2xl bg-white p-4">
        <FuruText
          furu={question.furu}
          yomi={question.yomi}
          vertical
          class="min-h-0 flex-1 text-2xl md:text-3xl [@media(max-height:500px)]:text-lg"
        />
        <p class="text-sm text-stone-500">太字の部分を漢字で書きましょう</p>
      </div>
    {/snippet}
    {#snippet canvas()}
      {#key index}
        <HandwritingCanvas
          {ops}
          {tool}
          width={tool === "pen"
            ? PEN_WIDTHS[settings.value.penWidth]
            : ERASER_WIDTH}
          penOnly={settings.value.penOnly}
          onchange={(o) => setInk(o)}
          label="{index + 1}問目の手書き欄"
        />
      {/key}
    {/snippet}
    {#snippet nav()}
      <div class="grid grid-cols-3 gap-2">
        <button
          class="{btn.secondary} {navBtn}"
          disabled={index === 0}
          onclick={() => kanjiQuiz.goTo(index - 1)}>前の問題</button
        >
        <button
          class="{btn.secondary} {navBtn}"
          onclick={() => kanjiQuiz.giveUp(index)}
          data-testid="dont-know">分からない</button
        >
        {#if each}
          <button
            class="{btn.primary} {navBtn}"
            onclick={() => kanjiQuiz.reveal(index)}>答え合わせ</button
          >
        {:else if isLast}
          <button class="{btn.primary} {navBtn}" onclick={() => toGrading()}
            >採点へ進む</button
          >
        {:else}
          <button
            class="{btn.primary} {navBtn}"
            onclick={() => kanjiQuiz.goTo(index + 1)}>次の問題</button
          >
        {/if}
      </div>
    {/snippet}
  </AnswerLayout>
{/if}

<Dialog open={confirmBlank} title="書いていない問題があります">
  {blankList.map((i) => `${i + 1}問目`).join("、")} が未記入です。このまま採点に進みますか？
  {#snippet actions()}
    <button
      class={btn.secondary}
      onclick={() => {
        confirmBlank = false;
        kanjiQuiz.goTo(blankList[0] ?? 0);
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
        await kanjiQuiz.discard();
        router.go("home");
      }}>破棄する</button
    >
    <button
      class={btn.primary}
      onclick={async () => {
        confirmQuit = false;
        await kanjiQuiz.suspend();
        router.go("home");
      }}>あとで再開</button
    >
  {/snippet}
</Dialog>
