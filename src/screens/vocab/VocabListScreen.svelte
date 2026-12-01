<script lang="ts">
  import { untrack } from "svelte";
  import { btn } from "../../components/buttons";
  import { sanitizeVocabRange } from "../../domain/vocab/records";
  import { matchesWord, statsByWord } from "../../domain/vocab/stats";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabSettings } from "../../state/vocab/settings.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import Meaning from "./Meaning.svelte";
  import Sentence from "./Sentence.svelte";

  /**
   * 英単語の一覧（岩英語の単語一覧）。ホームで選んだ範囲の単語を番号順に並べる。
   * 文字で探すときは全部の単語から探す。英単語か意味を隠して、覚えたかの確認にも使える。
   */
  const range = untrack(() =>
    sanitizeVocabRange(vocabSettings.value.range, vocabWords.max),
  );
  let query = $state("");
  let hide = $state<"none" | "en" | "ja">("none");
  let opened = $state<number | null>(null);
  let revealed = $state.raw<Set<number>>(new Set());

  const records = $derived(
    new Map(
      statsByWord(vocabHistory.attempts, vocabWords.list).map((s) => [s.n, s]),
    ),
  );
  const searching = $derived(query.trim() !== "");
  const shown = $derived(
    searching
      ? vocabWords.list.filter((w) => matchesWord(w, query))
      : vocabWords.inRange(range.from, range.to),
  );

  function reveal(n: number) {
    revealed = new Set([...revealed, n]);
  }
  $effect(() => {
    void hide;
    revealed = new Set();
  });
</script>

<div class="mx-auto max-w-3xl pb-16">
  <div
    class="top-0 z-10 space-y-3 border-b border-stone-200 bg-stone-50/95 p-4 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur [@media(min-height:600px)]:sticky"
  >
    <header class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <a href="#/en" class="text-stone-500 underline">戻る</a>
      <h1 class="text-xl font-bold">単語一覧</h1>
      <span class="text-sm text-stone-500" data-testid="list-count"
        >{searching
          ? `${shown.length} 語（全体から）`
          : `${range.from}〜${range.to}（${shown.length} 語）`}</span
      >
    </header>
    <div class="flex flex-wrap items-center gap-2 text-sm">
      <input
        type="search"
        bind:value={query}
        placeholder="英単語・意味・番号で探す"
        aria-label="文字で探す"
        class="min-h-11 min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 text-base"
      />
      <select
        class="min-h-11 rounded-lg border border-stone-300 bg-white px-2"
        bind:value={hide}
        aria-label="隠す"
      >
        <option value="none">全部見せる</option>
        <option value="en">英単語を隠す</option>
        <option value="ja">意味を隠す</option>
      </select>
    </div>
  </div>

  <ul class="divide-y divide-stone-200 bg-white" data-testid="word-list">
    {#each shown as w (w.n)}
      {@const rec = records.get(w.n)}
      {@const hidden = hide !== "none" && !revealed.has(w.n)}
      <li class="p-3">
        <div class="flex items-baseline gap-3">
          <span class="w-12 shrink-0 text-right text-sm text-stone-500"
            >{w.n}</span
          >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-baseline gap-x-3">
              {#if hidden && hide === "en"}
                <button class={btn.small} onclick={() => reveal(w.n)}
                  >英単語を見る</button
                >
              {:else}
                <span class="text-xl font-bold" lang="en">{w.en}</span>
              {/if}
              {#if rec}
                <span class="text-xs text-stone-500"
                  >○{rec.correct} ×{rec.wrong}</span
                >
              {/if}
              {#if vocabHistory.review.has(String(w.n))}
                <span
                  class="rounded bg-amber-100 px-1.5 text-xs font-bold text-amber-800"
                  >復習</span
                >
              {/if}
            </div>
            {#if hidden && hide === "ja"}
              <button class="{btn.small} mt-1" onclick={() => reveal(w.n)}
                >意味を見る</button
              >
            {:else}
              <Meaning ja={w.ja} class="text-stone-700" />
            {/if}
            <button
              class="mt-1 block text-sm text-stone-500 underline"
              aria-expanded={opened === w.n}
              onclick={() => (opened = opened === w.n ? null : w.n)}
              >例文</button
            >
            {#if opened === w.n}
              <Sentence
                word={w}
                show={hidden && hide === "en" ? "blank" : "mark"}
                class="mt-1 rounded-xl bg-stone-50 p-3"
              />
            {/if}
          </div>
        </div>
      </li>
    {:else}
      <li class="p-6 text-center text-stone-500">見つかりません</li>
    {/each}
  </ul>
</div>
