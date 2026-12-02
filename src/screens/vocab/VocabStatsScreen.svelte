<script lang="ts">
  import { btn } from "../../components/buttons";
  import { DEFAULT_CONFIG } from "../../domain/config";
  import { formatRate } from "../../domain/format";
  import { shuffle } from "../../domain/random";
  import type { SortDir } from "../../domain/stats";
  import { MODE_INFO } from "../../domain/vocab/modes";
  import { formatWordList, quizLabel, testLabel } from "../../domain/tests";
  import {
    matchesWord,
    sortWordStats,
    statsByBlock,
    statsByMode,
    statsByTest,
    statsByWord,
    vocabOverall,
    weakWords,
    type WordSortKey,
  } from "../../domain/vocab/stats";
  import { router } from "../../state/router.svelte";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { vocabWrite } from "../../state/vocab/write.svelte";
  import Meaning from "./Meaning.svelte";

  /** 英単語の統計（仕様書 13.6）。漢字の統計と同じ考え方で、区切りは「回」の代わりに100語ごと */
  const byWord = $derived(statsByWord(vocabHistory.attempts, vocabWords.list));
  const overall = $derived(vocabOverall(vocabHistory.attempts));
  const weak = $derived(weakWords(byWord, DEFAULT_CONFIG.weakMinAttempts));
  const blocks = $derived(
    statsByBlock(vocabHistory.attempts, vocabWords.list).filter(
      (b) => b.total > 0,
    ),
  );
  const modes = $derived(statsByMode(vocabHistory.attempts));
  const byTest = $derived(statsByTest(vocabHistory.attempts, vocabWords.tests));

  let tab = $state<"weak" | "word" | "test" | "block" | "mode">("weak");
  let sortKey = $state<WordSortKey>("n");
  let sortDir = $state<SortDir>("asc");
  let query = $state("");
  const table = $derived(
    sortWordStats(
      byWord.filter((s) => matchesWord(s.word, query)),
      sortKey,
      sortDir,
    ),
  );

  function sortBy(k: WordSortKey) {
    if (sortKey === k) sortDir = sortDir === "asc" ? "desc" : "asc";
    else {
      sortKey = k;
      sortDir = k === "n" ? "asc" : "desc";
    }
  }

  /** 苦手な単語を手書きで書き取る */
  async function writeWeak() {
    const ns = weak.map((s) => s.n).filter((n) => vocabWords.get(n));
    if (!ns.length || vocabWrite.hasUnfinished) return;
    await vocabWrite.start(
      shuffle(ns, Math.random).slice(0, 20),
      { from: Math.min(...ns), to: Math.max(...ns) },
      false,
    );
    router.go("en/write");
  }

  const tabs = $derived(
    (
      [
        ["weak", "苦手な単語"],
        ["word", "単語ごと"],
        ["test", "テストごと"],
        ["block", "100語ごと"],
        ["mode", "モードごと"],
      ] as const
    ).filter(([k]) => k !== "test" || vocabWords.tests.length > 0),
  );
  const cols: [WordSortKey, string][] = [
    ["n", "番号"],
    ["total", "回数"],
    ["correct", "○"],
    ["wrong", "×"],
    ["rate", "正答率"],
  ];
</script>

<div class="mx-auto max-w-4xl space-y-6 p-4 pb-16">
  <header class="flex items-center gap-3">
    <a href="#/en" class="text-stone-500 underline">戻る</a>
    <h1 class="text-xl font-bold">英単語の統計</h1>
  </header>

  <section class="grid grid-cols-3 gap-3">
    <div class="rounded-2xl border border-stone-200 bg-white p-4">
      <p class="text-sm text-stone-500">累計の解答</p>
      <p class="text-2xl font-bold" data-testid="vocab-total">
        {overall.total}
      </p>
    </div>
    <div class="rounded-2xl border border-stone-200 bg-white p-4">
      <p class="text-sm text-stone-500">正答率</p>
      <p class="text-2xl font-bold" data-testid="vocab-rate">
        {overall.total ? formatRate(overall.rate) : "—"}
      </p>
    </div>
    <div class="rounded-2xl border border-stone-200 bg-white p-4">
      <p class="text-sm text-stone-500">挑戦した単語</p>
      <p class="text-2xl font-bold">
        {overall.words}<span class="text-sm font-normal text-stone-500">
          / {vocabWords.list.length}</span
        >
      </p>
    </div>
  </section>

  <div class="flex flex-wrap gap-2" role="tablist">
    {#each tabs as [k, label] (k)}
      <button
        role="tab"
        aria-selected={tab === k}
        class="min-h-11 rounded-lg border px-4 {tab === k
          ? 'border-stone-900 bg-stone-900 text-white'
          : 'border-stone-300 bg-white'}"
        onclick={() => (tab = k)}>{label}</button
      >
    {/each}
  </div>

  {#if tab === "weak"}
    {#if weak.length}
      <p class="text-sm text-stone-600">
        {DEFAULT_CONFIG.weakMinAttempts} 回以上答えて、間違えたことがある単語を、正答率の低い順に並べています。
      </p>
      <ul
        class="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white"
      >
        {#each weak.slice(0, 50) as s (s.questionId)}
          <li class="flex items-baseline gap-3 p-3">
            <span class="w-12 shrink-0 text-right text-sm text-stone-500"
              >{s.n}</span
            >
            <span class="min-w-24 text-lg font-bold" lang="en"
              >{s.word?.en ?? "（データにない単語）"}</span
            >
            <span class="min-w-0 flex-1 text-sm text-stone-700"
              >{#if s.word}<Meaning ja={s.word.ja} />{/if}</span
            >
            <span class="shrink-0 text-sm">{formatRate(s.rate)}</span>
          </li>
        {/each}
      </ul>
      <button
        class={btn.primary}
        disabled={vocabWrite.hasUnfinished}
        onclick={writeWeak}
        >苦手な単語を書き取る（{Math.min(weak.length, 20)}語）</button
      >
      {#if vocabWrite.hasUnfinished}
        <p class="text-sm text-stone-500">
          途中の書き取りがあるときは始められません（英単語のホームから再開か破棄をしてください）。
        </p>
      {/if}
    {:else}
      <p class="text-stone-500">苦手な単語はまだありません。</p>
    {/if}
  {:else if tab === "word"}
    <input
      type="search"
      bind:value={query}
      placeholder="英単語・意味・番号で探す"
      aria-label="文字で探す"
      class="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3"
    />
    <div class="overflow-x-auto rounded-2xl bg-white">
      <table class="w-full text-left">
        <thead class="text-sm text-stone-500">
          <tr>
            {#each cols as [k, label], i (k)}
              <th
                class="p-2"
                aria-sort={sortKey === k
                  ? sortDir === "asc"
                    ? "ascending"
                    : "descending"
                  : undefined}
              >
                <button
                  class="underline-offset-2 hover:underline"
                  onclick={() => sortBy(k)}
                  >{label}{sortKey === k
                    ? sortDir === "asc"
                      ? " ▲"
                      : " ▼"
                    : ""}</button
                >
              </th>
              {#if i === 0}<th class="p-2">英単語</th>{/if}
            {/each}
            <th class="p-2">最近</th>
          </tr>
        </thead>
        <tbody>
          {#each table as s (s.questionId)}
            <tr class="border-t border-stone-100">
              <td class="p-2 text-sm text-stone-500">{s.n}</td>
              <td class="p-2 font-bold" lang="en">{s.word?.en ?? "—"}</td>
              <td class="p-2">{s.total}</td>
              <td class="p-2">{s.correct}</td>
              <td class="p-2">{s.wrong}</td>
              <td class="p-2">{formatRate(s.rate)}</td>
              <td class="p-2 text-sm tracking-tight"
                >{s.history
                  .slice(-5)
                  .map((ok) => (ok ? "○" : "×"))
                  .join("")}</td
              >
            </tr>
          {:else}
            <tr
              ><td class="p-2 text-stone-500" colspan="7"
                >まだ記録がありません</td
              ></tr
            >
          {/each}
        </tbody>
      </table>
    </div>
  {:else if tab === "test"}
    <p class="text-sm text-stone-600">
      テストの範囲（小テストを合わせたもの）と、小テストごとの記録です。
    </p>
    {#each byTest as t (t.test.id)}
      <table
        class="w-full rounded-2xl bg-white text-left"
        data-testid="vocab-test-stats"
      >
        <caption class="p-2 text-left font-bold">{testLabel(t.test)}</caption>
        <thead class="text-sm text-stone-500">
          <tr>
            <th class="p-2">範囲</th><th class="p-2">挑戦した単語</th><th
              class="p-2">解答数</th
            ><th class="p-2">正答率</th>
          </tr>
        </thead>
        <tbody>
          {#each t.quizzes as q (q.name)}
            <tr class="border-t border-stone-100">
              <td class="p-2"
                >{quizLabel(q.name)}<span class="block text-xs text-stone-500"
                  >{formatWordList(
                    t.test.quizzes.find((x) => x.name === q.name)?.words ?? [],
                  )}</span
                ></td
              >
              <td class="p-2">{q.tried} / {q.size}</td>
              <td class="p-2">{q.total}</td>
              <td class="p-2">{q.total ? formatRate(q.rate) : "—"}</td>
            </tr>
          {/each}
          <tr class="border-t-2 border-stone-300 font-bold">
            <td class="p-2">合計</td>
            <td class="p-2">{t.tried} / {t.size}</td>
            <td class="p-2">{t.total}</td>
            <td class="p-2">{t.total ? formatRate(t.rate) : "—"}</td>
          </tr>
        </tbody>
      </table>
    {/each}
  {:else if tab === "block"}
    <table class="w-full rounded-2xl bg-white text-left">
      <thead class="text-sm text-stone-500">
        <tr>
          <th class="p-2">番号</th><th class="p-2">挑戦した単語</th><th
            class="p-2">解答数</th
          ><th class="p-2">正答率</th>
        </tr>
      </thead>
      <tbody>
        {#each blocks as b (b.from)}
          <tr class="border-t border-stone-100">
            <td class="p-2">{b.from}〜{b.to}</td>
            <td class="p-2">{b.tried} / {b.size}</td>
            <td class="p-2">{b.total}</td>
            <td class="p-2">{formatRate(b.rate)}</td>
          </tr>
        {:else}
          <tr
            ><td class="p-2 text-stone-500" colspan="4">まだ記録がありません</td
            ></tr
          >
        {/each}
      </tbody>
    </table>
  {:else}
    <table class="w-full rounded-2xl bg-white text-left">
      <thead class="text-sm text-stone-500">
        <tr>
          <th class="p-2">モード</th><th class="p-2">解答数</th><th class="p-2"
            >正答</th
          ><th class="p-2">正答率</th>
        </tr>
      </thead>
      <tbody>
        {#each modes as m (m.mode)}
          <tr class="border-t border-stone-100">
            <td class="p-2">{MODE_INFO[m.mode].title}</td>
            <td class="p-2">{m.total}</td>
            <td class="p-2">{m.correct}</td>
            <td class="p-2">{formatRate(m.rate)}</td>
          </tr>
        {:else}
          <tr
            ><td class="p-2 text-stone-500" colspan="4">まだ記録がありません</td
            ></tr
          >
        {/each}
      </tbody>
    </table>
  {/if}
</div>
