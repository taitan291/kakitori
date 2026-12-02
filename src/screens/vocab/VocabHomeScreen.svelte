<script lang="ts">
  import { untrack } from "svelte";
  import CountPicker from "../../components/CountPicker.svelte";
  import Dialog from "../../components/Dialog.svelte";
  import { btn } from "../../components/buttons";
  import {
    CATEGORIES,
    MODE_INFO,
    VOCAB_MODES,
    needsSentence,
    type VocabMode,
  } from "../../domain/vocab/modes";
  import {
    parseRangeInput,
    sanitizeVocabRange,
  } from "../../domain/vocab/records";
  import { formatWordList, quizLabel, testLabel } from "../../domain/tests";
  import { wordsSummary } from "../../domain/vocab/stats";
  import { blankInfo } from "../../domain/vocab/words";
  import { router } from "../../state/router.svelte";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabSettings } from "../../state/vocab/settings.svelte";
  import { vocabStudy } from "../../state/vocab/study.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { vocabWrite } from "../../state/vocab/write.svelte";
  import { candidateWords, pickWords } from "./start";

  /** 英単語のホーム（仕様書 13.3）: 範囲、出題する単語、問題数、モードを選ぶ */
  const initial = untrack(() =>
    sanitizeVocabRange(vocabSettings.value.range, vocabWords.max),
  );
  let fromText = $state(String(initial.from));
  let toText = $state(String(initial.to));
  let notice = $state("");
  let waiting = $state<VocabMode | null>(null);

  const parsed = $derived(parseRangeInput(fromText, toText, vocabWords.max));
  const range = $derived(parsed.ok ? parsed.range : initial);
  // 範囲をテスト（小テストの組み合わせ）で決めるとき（仕様書 9.6）
  const test = $derived(vocabWords.findTest(vocabSettings.value.test));
  const quizzes = $derived(vocabSettings.value.quizzes);
  const words = $derived(
    test
      ? vocabWords.inTest(test, quizzes)
      : vocabWords.inRange(range.from, range.to),
  );
  const ok = $derived(test ? words.length > 0 : parsed.ok);
  /** 記録に残す範囲（テストのときは、選んだ単語の最初から最後まで） */
  const sessionRange = $derived(
    test
      ? words.length
        ? { from: words[0]!.n, to: words[words.length - 1]!.n }
        : null
      : parsed.ok
        ? parsed.range
        : null,
  );
  const summary = $derived(wordsSummary(vocabHistory.attempts, words));

  function chooseTest(id: string) {
    vocabSettings.update({ test: id || null, quizzes: null });
  }

  function isQuizOn(name: string) {
    return !quizzes || quizzes.includes(name);
  }

  function toggleQuiz(name: string) {
    if (!test) return;
    const all = test.quizzes.map((q) => q.name);
    const on = quizzes ?? all;
    const next = all.filter((n) =>
      n === name ? !on.includes(n) : on.includes(n),
    );
    vocabSettings.update({
      quizzes: next.length === all.length ? null : next,
    });
  }
  const reviewInRange = $derived(
    words.filter((w) => vocabHistory.review.has(String(w.n))).length,
  );
  const withSentence = $derived(words.filter((w) => blankInfo(w)).length);
  const target = $derived(vocabSettings.value.target);
  const targetCount = $derived(
    target === "review" ? reviewInRange : words.length,
  );

  // 正しい範囲になったら保存する（次に開いたときに復元）
  $effect(() => {
    if (!parsed.ok) return;
    const r = parsed.range;
    const saved = untrack(() => vocabSettings.value.range);
    if (saved?.from !== r.from || saved?.to !== r.to)
      untrack(() => vocabSettings.update({ range: r }));
  });

  async function start(mode: VocabMode, force = false) {
    notice = "";
    const r = sessionRange;
    if (!ok || !r) return;
    const review = target === "review" ? vocabHistory.review : null;
    const list = candidateWords(words, mode, review);
    if (list.length === 0) {
      notice =
        target === "review"
          ? "この範囲の復習リストに、このモードで出せる単語がありません。"
          : needsSentence(mode)
            ? "この範囲には、文章を使う問題にできる例文がありません。範囲を変えてください。"
            : "この範囲には単語がありません。";
      return;
    }
    const picked = pickWords(list, vocabSettings.value.count);
    if (mode === "write") {
      if (vocabWrite.hasUnfinished && !force) {
        waiting = mode;
        return;
      }
      waiting = null;
      await vocabWrite.start(
        picked.map((w) => w.n),
        r,
        target === "review",
      );
      router.go("en/write");
    } else {
      vocabStudy.start(mode, picked, r, target === "review");
      router.go("en/study");
    }
  }
</script>

<div
  class="mx-auto max-w-2xl space-y-5 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16"
>
  <header class="flex items-center justify-between gap-3">
    <div class="flex items-center gap-3">
      <a href="#/" class="text-stone-500 underline">トップ</a>
      <h1 class="text-2xl font-bold">英単語</h1>
    </div>
    <a href="#/settings" class="text-stone-600 underline">設定</a>
  </header>

  {#if vocabWrite.pending}
    <div class="rounded-2xl border border-sky-300 bg-sky-50 p-4" role="status">
      <p class="mb-2">
        途中の書き取り（{vocabWrite.pending.quiz.questionIds.length} 語）があります。
      </p>
      <div class="flex gap-2">
        <button
          class={btn.primary}
          onclick={() => {
            vocabWrite.resumePending();
            router.go(vocabWrite.route);
          }}>続きから再開する</button
        >
        <button
          class={btn.secondary}
          onclick={() => vocabWrite.discardPending()}>破棄する</button
        >
      </div>
    </div>
  {/if}

  <section class="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
    <h2 class="font-bold">出題範囲</h2>
    {#if vocabWords.tests.length > 0}
      <select
        class="min-h-12 w-full rounded-lg border border-stone-300 bg-white px-3 text-lg"
        aria-label="範囲の決め方"
        data-testid="vocab-test"
        value={test?.id ?? ""}
        onchange={(e) => chooseTest(e.currentTarget.value)}
      >
        <option value="">番号で指定</option>
        {#each vocabWords.tests as t (t.id)}
          <option value={t.id}>{testLabel(t)} の範囲</option>
        {/each}
      </select>
    {/if}
    {#if test}
      <div class="flex flex-wrap gap-2" data-testid="vocab-quizzes">
        {#each test.quizzes as q (q.name)}
          <label
            class="flex min-h-11 items-center gap-2 rounded-lg border border-stone-300 px-3"
          >
            <input
              type="checkbox"
              class="size-5"
              checked={isQuizOn(q.name)}
              onchange={() => toggleQuiz(q.name)}
            />
            <span
              >{quizLabel(q.name)}<span class="ml-1 text-sm text-stone-500"
                >{formatWordList(q.words)}</span
              ></span
            >
          </label>
        {/each}
      </div>
    {:else}
      <div class="flex flex-wrap items-end gap-3">
        <label class="flex flex-col text-sm text-stone-600">
          開始
          <input
            bind:value={fromText}
            inputmode="numeric"
            autocomplete="off"
            aria-label="開始番号"
            aria-invalid={!parsed.ok}
            class="min-h-12 w-28 rounded-lg border border-stone-300 px-3 text-xl text-stone-900"
          />
        </label>
        <span class="pb-3 text-xl">〜</span>
        <label class="flex flex-col text-sm text-stone-600">
          終了
          <input
            bind:value={toText}
            inputmode="numeric"
            autocomplete="off"
            aria-label="終了番号"
            aria-invalid={!parsed.ok}
            class="min-h-12 w-28 rounded-lg border border-stone-300 px-3 text-xl text-stone-900"
          />
        </label>
        <span class="pb-3 text-sm text-stone-500">全 {vocabWords.max} 語</span>
      </div>
    {/if}
    {#if ok}
      <p data-testid="range-words">
        <strong>{words.length}</strong> 語
        {#if summary.words}
          <span class="text-sm text-stone-600"
            >・これまでに {summary.words} 語に挑戦・正答率 {Math.round(
              summary.rate * 100,
            )}%</span
          >
        {/if}
      </p>
    {:else}
      <p class="text-red-700" role="alert">
        {test || parsed.ok ? "小テストを1つ以上選んでください" : parsed.error}
      </p>
    {/if}
    <div class="flex flex-wrap gap-2">
      <a href="#/en/list" class={btn.small}>単語一覧</a>
      <a href="#/en/stats" class={btn.small}>統計</a>
    </div>
  </section>

  <section class="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
    <h2 class="font-bold">出題する単語</h2>
    <div class="flex flex-wrap gap-x-5 gap-y-1">
      <label class="flex min-h-11 items-center gap-2">
        <input
          type="radio"
          class="size-5"
          checked={target === "all"}
          onchange={() => vocabSettings.update({ target: "all" })}
        />
        範囲のすべて
      </label>
      <label class="flex min-h-11 items-center gap-2">
        <input
          type="radio"
          class="size-5"
          checked={target === "review"}
          onchange={() => vocabSettings.update({ target: "review" })}
        />
        範囲の復習リスト<span class="text-sm text-stone-500"
          >（<span data-testid="vocab-review-count">{reviewInRange}</span
          >語）</span
        >
      </label>
    </div>
    <h2 class="font-bold">問題数</h2>
    <CountPicker
      value={vocabSettings.value.count}
      max={targetCount}
      onchange={(n) => {
        if (n !== untrack(() => vocabSettings.value.count))
          vocabSettings.update({ count: n });
      }}
    />
    {#if withSentence < words.length}
      <p class="text-sm text-stone-500">
        文章を使う3つのモードは、例文に該当の語がある {withSentence} 語が対象です。
      </p>
    {/if}
  </section>

  {#if notice}<p class="text-red-700" role="alert">{notice}</p>{/if}

  {#each CATEGORIES as c (c.id)}
    <section class="space-y-2">
      <h2 class="text-lg font-bold">
        {c.title}<small class="ml-2 text-sm font-normal text-stone-500"
          >{c.sub}</small
        >
      </h2>
      {#each VOCAB_MODES.filter((m) => MODE_INFO[m].category === c.id) as m (m)}
        <button
          class="flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left disabled:opacity-40 {m ===
          'write'
            ? 'border-stone-900 bg-stone-900 text-white'
            : 'border-stone-300 bg-white'}"
          disabled={!ok}
          onclick={() => start(m)}
        >
          <span class="min-w-0 flex-1">
            <span class="block text-lg font-bold">{MODE_INFO[m].title}</span>
            <span
              class="block text-sm {m === 'write'
                ? 'text-stone-300'
                : 'text-stone-500'}">{MODE_INFO[m].description}</span
            >
          </span>
          <span aria-hidden="true" class="text-2xl">›</span>
        </button>
      {/each}
    </section>
  {/each}
</div>

<Dialog open={waiting !== null} title="途中の書き取りがあります">
  採点が終わっていない書き取りがあります。破棄して新しく始めますか？（破棄した回は統計に記録されません）
  {#snippet actions()}
    <button class={btn.secondary} onclick={() => (waiting = null)}
      >やめる</button
    >
    <button
      class={btn.danger}
      onclick={async () => {
        await vocabWrite.discard();
        if (waiting) await start(waiting, true);
      }}>破棄して始める</button
    >
  {/snippet}
</Dialog>
