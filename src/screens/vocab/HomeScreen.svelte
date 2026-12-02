<script lang="ts">
  import { untrack } from "svelte";
  import CountPicker from "../../components/CountPicker.svelte";
  import PendingBanner from "../../components/PendingBanner.svelte";
  import ScreenHeader from "../../components/ScreenHeader.svelte";
  import UpdateBanner from "../../components/UpdateBanner.svelte";
  import { btn, card } from "../../components/buttons";
  import {
    MODE_INFO,
    PRACTICE_MODES,
    TEST_MODES,
    isTestMode,
    needsSentence,
    type VocabMode,
  } from "../../domain/vocab/modes";
  import { EXAM_LAYOUT, EXAM_SIZE } from "../../domain/vocab/paper";
  import {
    parseRangeInput,
    sanitizeVocabRange,
  } from "../../domain/vocab/records";
  import { formatWordList, quizLabel, testLabel } from "../../domain/tests";
  import { wordsSummary } from "../../domain/vocab/stats";
  import { blankInfo } from "../../domain/vocab/words";
  import { launcher } from "../../state/launcher.svelte";
  import { router } from "../../state/router.svelte";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabSettings } from "../../state/vocab/settings.svelte";
  import { vocabStudy } from "../../state/vocab/study.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { vocabQuiz } from "../../state/vocab/quiz.svelte";
  import { candidateWords, makePaper, pickWords } from "./start";
  import { makeSheet, rangeSubtitle } from "./sheet-make";

  /** 英単語のホーム（仕様書 13.3）: 範囲、出題する単語、問題数、テスト用・練習用のモードを選ぶ */
  const initial = untrack(() =>
    sanitizeVocabRange(vocabSettings.value.range, vocabWords.max),
  );
  let fromText = $state(String(initial.from));
  let toText = $state(String(initial.to));
  let notice = $state("");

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

  async function start(mode: VocabMode) {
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
    if (isTestMode(mode)) {
      const paper = makePaper(
        mode,
        list,
        vocabSettings.value.count,
        words,
        vocabWords.list,
      );
      const sheet =
        mode === "exam"
          ? await makeSheet(
              paper,
              test
                ? `${testLabel(test)}・${rangeSubtitle(r)}`
                : rangeSubtitle(r),
            )
          : null;
      await launcher.launchVocab(paper, r, target === "review", sheet);
    } else {
      const picked = pickWords(list, vocabSettings.value.count);
      vocabStudy.start(mode, picked, r, target === "review");
      router.go("en/study");
    }
  }
</script>

<div
  class="mx-auto max-w-2xl space-y-5 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16"
>
  <ScreenHeader title="英単語" back="#/" backLabel="トップ" large settings />

  <UpdateBanner />

  {#if vocabQuiz.pending}
    <PendingBanner
      text="途中のテスト（{vocabQuiz.pending.quiz.questionIds
        .length} 問）があります。"
      onresume={() => {
        vocabQuiz.resumePending();
        router.go(vocabQuiz.route);
      }}
      ondiscard={() => vocabQuiz.discardPending()}
    />
  {/if}

  <section class="{card} space-y-3">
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
              >{quizLabel(q)}<span class="ml-1 text-sm text-stone-500"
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

  <section class="{card} space-y-3">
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
        テスト用と、例文を使う練習は、例文に該当の語がある {withSentence} 語が対象です。
      </p>
    {/if}
  </section>

  {#if notice}<p class="text-red-700" role="alert">{notice}</p>{/if}

  {#snippet modeButton(m: VocabMode, primary: boolean)}
    <button
      class="flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left disabled:opacity-40 {primary
        ? 'border-stone-900 bg-stone-900 text-white'
        : 'border-stone-300 bg-white'}"
      disabled={!ok}
      onclick={() => start(m)}
    >
      <span class="min-w-0 flex-1">
        <span class="block text-lg font-bold">{MODE_INFO[m].title}</span>
        <span
          class="block text-sm {primary ? 'text-stone-300' : 'text-stone-500'}"
          >{MODE_INFO[m].description}</span
        >
      </span>
      <span aria-hidden="true" class="text-2xl">›</span>
    </button>
  {/snippet}

  <section class="space-y-2" aria-labelledby="vocab-test-heading">
    <h2 id="vocab-test-heading" class="text-lg font-bold">
      テスト用<small class="ml-2 text-sm font-normal text-stone-500"
        >手書きかキーボードで答え、最後にまとめて採点</small
      >
    </h2>
    {#each TEST_MODES as m (m)}
      {@render modeButton(m, m === "exam")}
    {/each}
    <p class="text-sm text-stone-500">
      小テスト形式は問題数の設定に関係なく {EXAM_SIZE} 問（A {EXAM_LAYOUT.tchoose}・B
      {EXAM_LAYOUT.tfill}・C {EXAM_LAYOUT.tmean}）です。範囲の単語が足りないときは減らします。
    </p>
  </section>

  <section class="space-y-2" aria-labelledby="vocab-practice-heading">
    <h2 id="vocab-practice-heading" class="text-lg font-bold">
      練習用<small class="ml-2 text-sm font-normal text-stone-500"
        >1問ずつその場で答え合わせ</small
      >
    </h2>
    {#each PRACTICE_MODES as m (m)}
      {@render modeButton(m, false)}
    {/each}
  </section>
</div>
