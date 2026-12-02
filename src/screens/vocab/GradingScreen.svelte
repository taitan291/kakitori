<script lang="ts">
  import GradingFrame from "../../components/GradingFrame.svelte";
  import InkView from "../../handwriting/InkView.svelte";
  import { ENGLISH_ASPECT } from "../../handwriting/guides";
  import { router } from "../../state/router.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { vocabQuiz } from "../../state/vocab/quiz.svelte";
  import Meaning from "./Meaning.svelte";
  import Sentence from "./Sentence.svelte";

  /**
   * 英単語の自己採点（仕様書 13.4）: 意味、正しいつづり、自分の手書き、例文。
   * 枠は漢字と共通の GradingFrame
   */
  const index = $derived(vocabQuiz.quiz?.index ?? 0);
  const word = $derived(
    vocabWords.get(vocabQuiz.quiz?.questionIds[index] ?? ""),
  );
  let box = $state({ w: 0, h: 0 });
  const inkWidth = $derived(
    Math.max(200, Math.min(box.w, (box.h * 0.9) / ENGLISH_ASPECT, 900)),
  );

  $effect(() => {
    if (vocabQuiz.route !== "en/grade") router.go(vocabQuiz.route, true);
  });
</script>

{#if word}
  <GradingFrame
    quiz={vocabQuiz}
    onconfirmed={() => router.go("en/result")}
    class="mx-auto max-w-5xl"
  >
    <div class="rounded-2xl bg-white p-4">
      <p class="text-xs text-stone-500">意味</p>
      <p class="text-xl font-bold"><Meaning ja={word.ja} /></p>
      <p class="mt-2 text-xs text-stone-500">正しいつづり</p>
      <p
        class="text-5xl font-bold break-all"
        lang="en"
        data-testid="correct-word"
      >
        {word.en}
      </p>
    </div>

    <div
      class="flex min-h-0 flex-1 flex-col items-center justify-center"
      bind:clientWidth={box.w}
      bind:clientHeight={box.h}
    >
      {#if vocabQuiz.methods[index] === "type"}
        <p class="text-xs text-stone-500">
          自分の答え（キーボード。自動で○×を付けました。違っていたら付け直せます）
        </p>
        <p
          class="min-h-16 w-full max-w-3xl rounded-xl border-2 border-stone-300 bg-white px-4 py-2 text-center text-4xl break-all"
          lang="en"
          data-testid="typed-answer"
        >
          {vocabQuiz.typed[index] || "（未記入）"}
        </p>
      {:else}
        <p class="text-xs text-stone-500">自分の手書き</p>
        <InkView
          ops={vocabQuiz.inks[index] ?? []}
          size={inkWidth}
          aspect={ENGLISH_ASPECT}
          guide="english"
        />
      {/if}
    </div>

    <Sentence {word} class="rounded-2xl bg-white p-3" />
  </GradingFrame>
{/if}
