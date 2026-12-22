<script lang="ts">
  import ResultScore from "../../components/ResultScore.svelte";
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
  /** 点数のカードの上に出す、何をしたか（モード・範囲・復習） */
  const title = $derived(
    r
      ? `${MODE_INFO[r.mode].title}・${r.range.from}〜${r.range.to}${r.review ? "・復習" : ""}`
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
    <ResultScore {title} correct={total - r.wrong.length} {total} />

    {#if wrongWords.length}
      <section>
        <h2 class="mb-2 text-lg font-bold">
          × の単語（{wrongWords.length}）
        </h2>
        <ul
          class="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white"
        >
          {#each wrongWords as w, i (w.n)}
            <li
              class="flex animate-rise items-baseline gap-3 p-3"
              style:animation-delay="{Math.min(i, 10) * 30}ms"
            >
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
        onclick={again}>続ける（{r.range.from}〜{r.range.to}）</button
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
