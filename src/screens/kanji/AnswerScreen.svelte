<script lang="ts">
  import QuizDialogs from "../../components/QuizDialogs.svelte";
  import GradingFrame from "../../components/GradingFrame.svelte";
  import FuruText from "./FuruText.svelte";
  import GradingCard from "./GradingCard.svelte";
  import AnswerLayout from "../../components/layout/AnswerLayout.svelte";
  import { handleInkKey } from "../../components/keys";
  import HandwritingCanvas from "../../handwriting/HandwritingCanvas.svelte";
  import { InkEditor } from "../../state/ink-editor.svelte";
  import { kanjiQuiz } from "../../state/kanji/quiz.svelte";
  import { questions } from "../../state/kanji/questions.svelte";
  import { router } from "../../state/router.svelte";
  import { settings } from "../../state/settings.svelte";
  import ToolBar from "../../components/ToolBar.svelte";
  import QuizNav from "../../components/QuizNav.svelte";
  import QuizTop from "../../components/QuizTop.svelte";

  let dialogs: QuizDialogs | undefined = $state();

  const quiz = $derived(kanjiQuiz.quiz);
  const index = $derived(quiz?.index ?? 0);
  const total = $derived(quiz?.questionIds.length ?? 0);
  const question = $derived(
    quiz ? questions.get(quiz.questionIds[index] ?? "") : undefined,
  );
  const ops = $derived(kanjiQuiz.inks[index] ?? []);
  const ink = new InkEditor({
    ops: () => ops,
    save: (next) => kanjiQuiz.setInk(index, next),
    key: () => index,
  });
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

  function onKey(e: KeyboardEvent) {
    // 答え合わせ中のキーは GradingFrame が受ける
    if (showAnswer) return;
    if (handleInkKey(e, ink)) return;
    if (e.key === "ArrowRight") kanjiQuiz.goTo(index + 1);
    else if (e.key === "ArrowLeft") kanjiQuiz.goTo(index - 1);
    else if (e.key === "e") ink.toggleTool();
    else if (e.key === "Enter" && each) {
      // 1問ずつ採点: Enter で答え合わせ
      e.preventDefault();
      kanjiQuiz.reveal(index);
    }
  }
</script>

<svelte:window onkeydown={onKey} />

{#if quiz && question && showAnswer}
  <GradingFrame
    quiz={kanjiQuiz}
    step={each}
    peek={!each}
    onfinish={() => dialogs?.toGrading()}
    onquit={() => dialogs?.askQuit()}
    onconfirmed={() => router.go("result")}
  >
    <GradingCard {question} {ops} />
  </GradingFrame>
{:else if quiz && question}
  <AnswerLayout>
    {#snippet header()}
      <QuizTop
        onquit={() => dialogs?.askQuit()}
        current={index + 1}
        {total}
        sub="第{question.round}回 {question.number}番"
      />
    {/snippet}
    {#snippet tools()}
      <ToolBar {ink} />
    {/snippet}
    {#snippet text()}
      <div class="flex h-full flex-col gap-2 rounded-2xl bg-white p-4">
        <FuruText
          furu={question.furu}
          yomi={question.yomi}
          vertical
          class="min-h-0 flex-1 text-2xl md:text-3xl [@media(max-height:500px)]:text-lg"
        />
        <p class="text-sm text-stone-500">太字を漢字で書く</p>
      </div>
    {/snippet}
    {#snippet canvas()}
      {#key index}
        <HandwritingCanvas
          ops={ink.ops}
          tool={ink.tool}
          width={ink.width}
          penOnly={settings.value.penOnly}
          onchange={ink.write}
          label="{index + 1}問目の手書き欄"
        />
      {/key}
    {/snippet}
    {#snippet nav()}
      <QuizNav
        onprev={() => kanjiQuiz.goTo(index - 1)}
        prevDisabled={index === 0}
        ondontknow={() => kanjiQuiz.giveUp(index)}
        main={each
          ? { label: "答え合わせ", onclick: () => kanjiQuiz.reveal(index) }
          : isLast
            ? { label: "採点へ進む", onclick: () => dialogs?.toGrading() }
            : {
                label: "次",
                aria: "次の問題",
                arrow: true,
                onclick: () => kanjiQuiz.goTo(index + 1),
              }}
      />
      {#if kanjiQuiz.saveError}
        <p class="mt-2 text-sm text-red-700" role="alert">
          保存できませんでした: {kanjiQuiz.saveError}
        </p>
      {/if}
    {/snippet}
  </AnswerLayout>
{/if}

<QuizDialogs
  bind:this={dialogs}
  quiz={kanjiQuiz}
  home="home"
  grading="grading"
/>
