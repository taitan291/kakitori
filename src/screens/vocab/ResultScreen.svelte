<script lang="ts">
  import { btn } from "../../components/buttons";
  import { shuffle } from "../../domain/random";
  import {
    MODE_INFO,
    isTestMode,
    type VocabMode,
  } from "../../domain/vocab/modes";
  import { buildPaper } from "../../domain/vocab/paper";
  import type { Word } from "../../domain/vocab/words";
  import { launcher } from "../../state/launcher.svelte";
  import { router } from "../../state/router.svelte";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabResult } from "../../state/vocab/result.svelte";
  import { vocabSettings } from "../../state/vocab/settings.svelte";
  import { vocabStudy } from "../../state/vocab/study.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import Meaning from "./Meaning.svelte";
  import { candidateWords, makePaper, pickWords } from "./start";
  import { makeSheet, rangeSubtitle } from "./sheet-make";

  /** 英単語の結果（岩英語の結果画面と同じ。仕様書 13.3） */
  const r = $derived(vocabResult.value);
  const total = $derived(r?.numbers.length ?? 0);
  const summary = $derived.by(() => {
    const wrong = r?.wrong.length ?? 0;
    const rate = total ? Math.round(((total - wrong) / total) * 100) : 0;
    return `正答率 ${rate}%・${wrong ? `${wrong}語を間違えました` : "全問正解です"}`;
  });
  const wrongWords = $derived(
    (r?.wrong ?? [])
      .map((n) => vocabWords.get(n))
      .filter((w): w is Word => w !== undefined)
      .sort((a, b) => a.n - b.n),
  );

  $effect(() => {
    if (!r) router.go("en", true);
  });

  const rangeWords = () =>
    r ? vocabWords.inRange(r.range.from, r.range.to) : [];

  /** 間違えた単語だけでやり直す（テストは同じ形で、前の形の書き取りは B にする） */
  async function run(mode: VocabMode, words: Word[], review: boolean) {
    if (!r || words.length === 0) return;
    if (isTestMode(mode) || mode === "write") {
      const paper = buildPaper(
        mode === "write" ? "tfill" : mode,
        shuffle(words, Math.random),
        rangeWords(),
        vocabWords.list,
        Math.random,
      );
      const sheet =
        paper.mode === "exam"
          ? await makeSheet(paper, rangeSubtitle(r.range))
          : null;
      await launcher.launchVocab(paper, r.range, review, sheet);
    } else {
      vocabStudy.start(mode, words, r.range, review);
      router.go("en/study");
    }
  }

  /** 間違えた単語だけで、同じモードをもう一度 */
  const retry = () => r && run(r.mode, wrongWords, r.review);

  /** 同じ範囲・同じ設定で続けてやる */
  async function again() {
    if (!r) return;
    const mode = r.mode === "write" ? "tfill" : r.mode;
    const list = candidateWords(
      rangeWords(),
      mode,
      r.review ? vocabHistory.review : null,
    );
    if (isTestMode(mode)) {
      if (!list.length) return;
      const paper = makePaper(
        mode,
        list,
        vocabSettings.value.count,
        rangeWords(),
        vocabWords.list,
      );
      const sheet =
        paper.mode === "exam"
          ? await makeSheet(paper, rangeSubtitle(r.range))
          : null;
      await launcher.launchVocab(paper, r.range, r.review, sheet);
    } else {
      await run(mode, pickWords(list, vocabSettings.value.count), r.review);
    }
  }
</script>

{#if r}
  <div class="mx-auto max-w-2xl space-y-5 p-4 pb-16">
    <div class="rounded-2xl border-2 border-stone-900 bg-white p-5 text-center">
      <p class="text-sm text-stone-500">
        {MODE_INFO[r.mode].title}
        {r.range.from}〜{r.range.to}{r.review ? "（復習）" : ""}
      </p>
      <p class="text-5xl font-black" data-testid="score">
        {total - r.wrong.length}
        <span class="text-xl text-stone-500">/ {total}</span>
      </p>
      <p>{summary}</p>
    </div>

    {#if wrongWords.length}
      <section>
        <h2 class="mb-2 text-lg font-bold">
          間違えた単語（{wrongWords.length}語）
        </h2>
        <ul
          class="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white"
        >
          {#each wrongWords as w (w.n)}
            <li class="flex items-baseline gap-3 p-3">
              <span class="w-12 shrink-0 text-right text-sm text-stone-500"
                >{w.n}</span
              >
              <span class="min-w-24 text-xl font-bold" lang="en">{w.en}</span>
              <Meaning ja={w.ja} class="text-stone-700" />
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <div class="grid gap-3">
      {#if wrongWords.length}
        <button class={btn.primary} onclick={retry}
          >間違えた単語だけもう一度</button
        >
      {/if}
      <button
        class={wrongWords.length ? btn.secondary : btn.primary}
        onclick={again}>続けてやる（{r.range.from}〜{r.range.to}）</button
      >
      <button
        class={btn.secondary}
        onclick={() => {
          vocabResult.clear();
          router.go("en");
        }}>英単語のホームへ</button
      >
    </div>
  </div>
{/if}
