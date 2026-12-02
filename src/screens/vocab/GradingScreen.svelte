<script lang="ts">
  import GradingFrame from "../../components/GradingFrame.svelte";
  import InkView from "../../handwriting/InkView.svelte";
  import { ENGLISH_ASPECT } from "../../handwriting/guides";
  import { MODE_INFO } from "../../domain/vocab/modes";
  import { expectedAnswer } from "../../domain/vocab/paper";
  import { normalizeAnswer } from "../../domain/vocab/words";
  import { router } from "../../state/router.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { vocabQuiz } from "../../state/vocab/quiz.svelte";
  import Meaning from "./Meaning.svelte";
  import Sentence from "./Sentence.svelte";

  /**
   * 英単語のテストの自己採点（仕様書 13.4）: 正しい答え、自分の答え（手書きかキーボード）、例文と和訳。
   * A・B は例文の中の形が答え、C は日本語の訳が答え。枠は漢字と共通の GradingFrame
   */
  const index = $derived(vocabQuiz.quiz?.index ?? 0);
  const word = $derived(
    vocabWords.get(vocabQuiz.quiz?.questionIds[index] ?? ""),
  );
  const kind = $derived(vocabQuiz.kindAt(index));
  const typedHere = $derived(vocabQuiz.methods[index] === "type");
  const graded = $derived(vocabQuiz.quiz?.grades[index] ?? null);
  const choiceWords = $derived(
    (vocabQuiz.choices[index] ?? [])
      .map((n) => vocabWords.get(n))
      .filter((w) => w !== undefined),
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
  {@const answer = expectedAnswer(word, kind)}
  <GradingFrame
    quiz={vocabQuiz}
    onconfirmed={() => router.go("en/result")}
    class="mx-auto max-w-5xl"
  >
    <div class="rounded-2xl bg-white p-4">
      <p class="text-xs text-stone-500">
        <span
          class="mr-1 inline-block rounded border border-stone-400 px-1.5 font-bold text-stone-700"
          >{MODE_INFO[kind].short}</span
        >正しい答え
      </p>
      {#if kind === "tmean"}
        <p class="text-3xl font-bold" data-testid="correct-word">
          <Meaning ja={word.ja} />
        </p>
        <p class="mt-1 text-lg text-stone-600" lang="en">{word.en}</p>
      {:else}
        <p
          class="text-5xl font-bold break-all"
          lang="en"
          data-testid="correct-word"
        >
          {answer}
        </p>
        <p class="mt-1 text-stone-600">
          {#if normalizeAnswer(answer) !== normalizeAnswer(word.en)}<span
              class="mr-3"
              lang="en">原形 {word.en}</span
            >{/if}<Meaning ja={word.ja} />
        </p>
        {#if kind === "tchoose" && choiceWords.length}
          <p class="mt-1 text-sm text-stone-500" lang="en">
            語群: {choiceWords.map((c) => c.en).join(" / ")}
          </p>
        {/if}
      {/if}
    </div>

    <div
      class="flex min-h-0 flex-1 flex-col items-center justify-center"
      bind:clientWidth={box.w}
      bind:clientHeight={box.h}
    >
      {#if typedHere}
        <p class="text-xs text-stone-500">
          {#if graded === null}
            自分の答え（キーボード。自動では判定できなかったので、○×を付けてください）
          {:else}
            自分の答え（キーボード。自動で○×を付けました。違っていたら付け直せます）
          {/if}
        </p>
        <p
          class="min-h-16 w-full max-w-3xl rounded-xl border-2 border-stone-300 bg-white px-4 py-2 text-center text-4xl break-all"
          lang={kind === "tmean" ? "ja" : "en"}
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
          guide={kind === "tmean" ? null : "english"}
        />
      {/if}
    </div>

    <Sentence {word} class="rounded-2xl bg-white p-3" />
  </GradingFrame>
{/if}
