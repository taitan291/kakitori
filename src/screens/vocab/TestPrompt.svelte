<script lang="ts">
  import { MODE_INFO, type TestKind } from "../../domain/vocab/modes";
  import type { Word } from "../../domain/vocab/words";
  import Sentence from "./Sentence.svelte";

  /**
   * テストの問題文（仕様書 13.4。参考の小テストと同じ書き方）。
   * A: 英文の空欄＋語群、B: 英文の空欄＋和訳、C: 英文の太字の語。
   */
  let {
    word,
    kind,
    choices,
    method,
  }: {
    word: Word;
    kind: TestKind;
    /** A の語群 */
    choices: readonly Word[];
    method: "ink" | "type";
  } = $props();

  const verb = $derived(method === "type" ? "打つ" : "書く");
  const instruction = $derived(
    kind === "tchoose"
      ? `空欄に入る語を語群から選び、必要なら形を変えて${verb}`
      : kind === "tfill"
        ? `和訳に合う語を空欄に${verb}`
        : `太字の語の意味を日本語で${verb}`,
  );
</script>

<div class="rounded-2xl bg-white p-4 group-data-keyboard:py-2 short:py-2">
  <p class="text-sm text-stone-600">
    <span
      class="mr-1 inline-block rounded border border-stone-400 px-1.5 text-xs font-bold text-stone-700"
      data-testid="test-kind">{MODE_INFO[kind].short}</span
    ><span class="group-data-keyboard:hidden">{instruction}</span>
  </p>
  <Sentence
    {word}
    show={kind === "tmean" ? "bold" : "blank"}
    withJa={kind === "tfill"}
    class="mt-2 text-xl group-data-keyboard:mt-1 group-data-keyboard:text-lg short:mt-1 short:text-base [&_p:first-child]:text-2xl group-data-keyboard:[&_p:first-child]:text-xl short:[&_p:first-child]:text-lg"
  />
  {#if kind === "tchoose" && choices.length}
    <ul
      class="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-1 rounded-lg border-2 border-dotted border-stone-500 px-4 py-2 text-lg font-bold group-data-keyboard:mt-2 group-data-keyboard:py-1 short:mt-1 short:py-0.5 short:text-base"
      lang="en"
      aria-label="語群"
      data-testid="word-box"
    >
      {#each choices as c (c.n)}<li>{c.en}</li>{/each}
    </ul>
  {/if}
</div>
