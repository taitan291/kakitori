<script lang="ts">
  import ResultScore from "../../components/ResultScore.svelte";
  import { btn } from "../../components/buttons";
  import { shuffle } from "../../domain/random";
  import { MODE_INFO, isTestMode } from "../../domain/vocab/modes";
  import { buildPaper } from "../../domain/vocab/paper";
  import type { Word } from "../../domain/vocab/words";
  import { router } from "../../state/router.svelte";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabResult } from "../../state/vocab/result.svelte";
  import { vocabSettings } from "../../state/vocab/settings.svelte";
  import { vocabStudy } from "../../state/vocab/study.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import Meaning from "./Meaning.svelte";
  import {
    candidateWords,
    countFor,
    launchPaper,
    pickWords,
    poolLabel,
  } from "./start";

  /** 英単語の結果（岩英語の結果画面と同じ。仕様書 13.3） */
  const r = $derived(vocabResult.value);
  const total = $derived(r?.numbers.length ?? 0);
  /** 点数のカードの上に出す、何をしたか（モード・範囲・復習） */
  const title = $derived(
    r
      ? `${MODE_INFO[r.mode].title}・${poolLabel(r.range, r.pool)}${r.review ? "・復習" : ""}`
      : "",
  );
  const wrongWords = $derived(
    (r?.wrong ?? [])
      .map((n) => vocabWords.get(n))
      .filter((w): w is Word => w !== undefined)
      .sort((a, b) => a.n - b.n),
  );

  $effect(() => {
    if (!r) router.go("en", true);
  });

  const rangeWords = () => (r ? vocabWords.inPool(r.range, r.pool) : []);

  /** 選んだ単語で、同じモードの回を始める */
  async function run(words: Word[]) {
    if (!r || words.length === 0) return;
    const { mode, range, review, pool } = r;
    if (isTestMode(mode)) {
      const paper = buildPaper(
        mode,
        shuffle(words, Math.random),
        rangeWords(),
        vocabWords.list,
        Math.random,
      );
      await launchPaper(paper, range, review, pool);
    } else {
      vocabStudy.start(mode, words, range, review, pool);
      router.go("en/study");
    }
  }

  /** 間違えた単語だけで、同じモードをもう一度 */
  const retry = () => run(wrongWords);

  /** 同じ範囲・同じ設定で続けてやる */
  async function again() {
    if (!r) return;
    const list = candidateWords(
      rangeWords(),
      r.mode,
      r.review ? vocabHistory.review : null,
    );
    await run(pickWords(list, countFor(r.mode, vocabSettings.value.count)));
  }
</script>

{#if r}
  <div class="mx-auto max-w-2xl space-y-5 p-4 pb-16">
    <ResultScore {title} correct={total - r.wrong.length} {total} />

    {#if wrongWords.length}
      <section>
        <h2 class="mb-2 text-lg font-bold">
          × の単語（{wrongWords.length}）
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
        <button class={btn.primary} onclick={retry}>× だけもう一度</button>
      {/if}
      <button
        class={wrongWords.length ? btn.secondary : btn.primary}
        onclick={again}>続ける（{poolLabel(r.range, r.pool)}）</button
      >
      <button
        class={btn.secondary}
        onclick={() => {
          vocabResult.clear();
          router.go("en");
        }}>ホーム</button
      >
    </div>
  </div>
{/if}
