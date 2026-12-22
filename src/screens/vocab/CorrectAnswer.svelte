<script lang="ts">
  import { MODE_INFO, type TestKind } from "../../domain/vocab/modes";
  import { contextLabel } from "../../domain/vocab/meaning";
  import { expectedAnswer } from "../../domain/vocab/paper";
  import { normalizeAnswer, type Word } from "../../domain/vocab/words";
  import Meaning from "./Meaning.svelte";
  import Sentence from "./Sentence.svelte";

  /**
   * 採点の一番上に出す問題と正しい答え（仕様書 13.4。2026-12-08 ユーザー要望「一番上に問題と答え」）。
   * 問題は例文（答えの語を強調）と和訳。答えは A・B が文中の形と原形・意味（A は語群も）、C は訳と英単語。
   * C は例文の中で使われている意味を大きく出し、和訳のその場所も強調する（2026-12-08 ユーザー要望）。
   * まとめて採点する画面と、1問ずつ採点する答え合わせで共通
   */
  let {
    word,
    kind,
    choices = [],
  }: { word: Word; kind: TestKind; choices?: Word[] } = $props();

  const answer = $derived(expectedAnswer(word, kind));
  const context = $derived(kind === "tmean" ? contextLabel(word) : null);
</script>

<div class="rounded-2xl bg-white p-4" data-testid="question-answer">
  <p class="text-xs text-stone-500">
    <span
      class="mr-1 inline-block rounded border border-stone-400 px-1.5 font-bold text-stone-700"
      >{MODE_INFO[kind].short}</span
    >問題
  </p>
  <Sentence
    {word}
    markJa={kind === "tmean"}
    class="mb-3 border-b border-stone-200 pb-3"
  />
  {#key word.n}
    <div class="animate-rise">
      <p class="text-xs text-stone-500">正しい答え</p>
      {#if kind === "tmean" && context}
        <p class="text-3xl font-bold" data-testid="correct-word">{context}</p>
        <p class="mt-1 text-xs text-stone-500">
          この文での意味だけが正解です。ほかの訳は×
        </p>
        <p class="mt-1 text-stone-600" data-testid="all-meanings">
          <span class="mr-2" lang="en">{word.en}</span><Meaning ja={word.ja} />
        </p>
      {:else if kind === "tmean"}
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
        {#if kind === "tchoose" && choices.length}
          <p class="mt-1 text-sm text-stone-500" lang="en">
            語群: {choices.map((c) => c.en).join(" / ")}
          </p>
        {/if}
      {/if}
    </div>
  {/key}
</div>
