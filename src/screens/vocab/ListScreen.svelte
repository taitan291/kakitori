<script lang="ts">
  import ScreenHeader from "../../components/ScreenHeader.svelte";
  import SpeakButton from "../../components/SpeakButton.svelte";
  import { untrack } from "svelte";
  import { btn, pressed } from "../../components/buttons";
  import { formatWordList, quizLabel, testLabel } from "../../domain/tests";
  import type { Word } from "../../domain/vocab/words";
  import { matchesWord, statsByWord } from "../../domain/vocab/stats";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabSettings } from "../../state/vocab/settings.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import Meaning from "./Meaning.svelte";
  import Sentence from "./Sentence.svelte";
  import { shuffle } from "../../domain/random";
  import { buildPaper, EXAM_SIZE } from "../../domain/vocab/paper";
  import { blankInfo } from "../../domain/vocab/words";
  import { launcher } from "../../state/launcher.svelte";
  import { makeSheet } from "./sheet-make";

  /**
   * 英単語の一覧（岩英語の単語一覧）。ホームで選んだ範囲の単語を番号順に並べる。
   * テストを選ぶと、小テストの回ごと（日付つき）に分けて並べる（仕様書 9.6）。
   * ホームでテストから選んでいるときも、選んだ小テストの回ごとに分けて並べる。
   * 文字で探すときは全部の単語から探す。英単語か意味を隠して、覚えたかの確認にも使える。
   * 英単語の横に発音記号（アメリカ英語）と読み上げのボタン、開いた例文にも読み上げのボタンを出す。
   * 英単語を隠しているときは発音記号も隠すが、読み上げのボタンは残す（聞いて思い出す練習）。
   */
  const selection = untrack(() => vocabWords.selected());
  /** 表示するもの: "" はホームの範囲、テストIDならそのテストの回ごと */
  let view = $state("");
  /** ホームで定期テストを選んでいるときの、選んだ小テスト */
  const picks = untrack(() => vocabSettings.value.picks);
  const viewTest = $derived(vocabWords.findTest(view));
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

  interface Group {
    /** 回の見出し（なければ見出しなし） */
    title: string | null;
    sub: string;
    words: Word[];
  }
  const groups = $derived.by((): Group[] => {
    if (searching)
      return [
        {
          title: null,
          sub: "",
          words: vocabWords.list.filter((w) => matchesWord(w, query)),
        },
      ];
    if (viewTest)
      return viewTest.quizzes.map((q) => ({
        title: quizLabel(q),
        sub: formatWordList(q.words),
        words: vocabWords.inTest(viewTest, [q.name]),
      }));
    // ホームでテストから選んでいるときは、選んだ小テストの回ごとに分ける
    if (picks && selection.tests.length > 0)
      return selection.tests.flatMap((t) =>
        t.quizzes
          .filter((q) => {
            const on = picks[t.id];
            return !on || on.includes(q.name);
          })
          .map((q) => ({
            title:
              selection.tests.length > 1
                ? `${testLabel(t)} ${quizLabel(q)}`
                : quizLabel(q),
            sub: formatWordList(q.words),
            words: vocabWords.inTest(t, [q.name]),
          })),
      );
    return [{ title: null, sub: "", words: selection.words }];
  });
  const count = $derived(
    new Set(groups.flatMap((g) => g.words.map((w) => w.n))).size,
  );

  /** 表示中の単語（小テストにできるもの） */
  const examWords = $derived(
    [
      ...new Map(
        groups.flatMap((g) => g.words).map((w) => [w.n, w] as const),
      ).values(),
    ].filter((w) => blankInfo(w) !== null),
  );

  /** 表示中の単語で小テストをする（漢字の一覧の「N 問で出題する」と同じ場所。統計の出題と同じ形） */
  async function startShown() {
    const ws = examWords;
    if (!ws.length) return;
    const paper = buildPaper(
      "exam",
      shuffle(ws, Math.random),
      selection.words,
      vocabWords.list,
      Math.random,
    );
    const sheet = await makeSheet(paper, selection.label);
    const ns = ws.map((w) => w.n);
    await launcher.launchVocab(
      paper,
      { from: Math.min(...ns), to: Math.max(...ns) },
      false,
      sheet,
      ns,
    );
  }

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
    <ScreenHeader title="単語一覧" back="#/en">
      <span class="text-sm text-stone-500" data-testid="list-count"
        >{searching
          ? `${count} 語（全体から）`
          : viewTest
            ? `${testLabel(viewTest)}（${count} 語）`
            : `${selection.label}（${count} 語）`}</span
      >
      {#snippet actions()}
        <button
          class="{btn.small} ml-auto"
          disabled={!examWords.length}
          title="並んでいる単語のうち、例文に語があるものから出します"
          onclick={startShown}
          >小テスト（{Math.min(EXAM_SIZE, examWords.length)}問）</button
        >
      {/snippet}
    </ScreenHeader>
    <div class="flex flex-wrap items-center gap-2 text-sm">
      {#if vocabWords.tests.length > 0}
        <select
          class="min-h-11 w-36 rounded-lg border border-stone-300 bg-white px-2 sm:w-auto"
          bind:value={view}
          aria-label="表示する範囲"
          data-testid="list-view"
        >
          <option value="">ホームの範囲</option>
          {#each vocabWords.tests as t (t.id)}
            <option value={t.id}>{testLabel(t)}（小テストの回ごと）</option>
          {/each}
        </select>
      {/if}
      <input
        type="search"
        bind:value={query}
        placeholder="単語・意味・番号"
        aria-label="文字で探す"
        class="min-h-11 min-w-0 flex-1 basis-40 rounded-lg border border-stone-300 bg-white px-3 text-base"
      />
      <!-- 隠すのは漢字の一覧と同じ切り替えのボタン（2026-12-08 ユーザー要望「統一感」） -->
      {#each [["en", "英単語"], ["ja", "意味"]] as const as [h, name] (h)}
        <button
          class="{btn.small} {hide === h ? pressed : ''}"
          aria-pressed={hide === h}
          onclick={() => (hide = hide === h ? "none" : h)}
          >{name}を{hide === h ? "見る" : "隠す"}</button
        >
      {/each}
    </div>
  </div>

  {#each groups as g, gi (g.title ?? gi)}
    {#if g.title}
      <h2
        class="flex flex-wrap items-baseline gap-x-2 bg-stone-100 px-4 py-2 font-bold"
        data-testid="list-group"
      >
        {g.title}<span class="text-sm font-normal text-stone-500"
          >{g.sub}（{g.words.length} 語）</span
        >
      </h2>
    {/if}
    <ul class="divide-y divide-stone-200 bg-white" data-testid="word-list">
      {#each g.words as w (w.n)}
        {@render row(w)}
      {:else}
        <li class="p-6 text-center text-stone-500">見つかりません</li>
      {/each}
    </ul>
  {/each}
</div>

{#snippet row(w: Word)}
  {@const rec = records.get(w.n)}
  {@const hidden = hide !== "none" && !revealed.has(w.n)}
  <li class="p-3">
    <div class="flex items-baseline gap-3">
      <span class="w-12 shrink-0 text-right text-sm text-stone-500">{w.n}</span>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-baseline gap-x-3">
          {#if hidden && hide === "en"}
            <button class={btn.small} onclick={() => reveal(w.n)}
              >英単語を見る</button
            >
          {:else}
            <span class="text-xl font-bold" lang="en">{w.en}</span>
            {#if w.ipa}
              <span class="ipa text-stone-500" data-testid="ipa">/{w.ipa}/</span
              >
            {/if}
          {/if}
          <SpeakButton
            text={w.en}
            label="英単語を読み上げる"
            class="-my-2 self-center"
          />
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
          onclick={() => (opened = opened === w.n ? null : w.n)}>例文</button
        >
        {#if opened === w.n}
          <div class="mt-1 flex items-start gap-1 rounded-xl bg-stone-50 p-3">
            <Sentence
              word={w}
              show={hidden && hide === "en" ? "blank" : "mark"}
              class="min-w-0 flex-1"
            />
            <SpeakButton
              text={w.ex}
              label="例文を読み上げる"
              class="-mt-1 -mr-1"
            />
          </div>
        {/if}
      </div>
    </div>
  </li>
{/snippet}
