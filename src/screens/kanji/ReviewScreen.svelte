<script lang="ts">
  import ScreenHeader from "../../components/ScreenHeader.svelte";
  import TestBadge from "./TestBadge.svelte";
  import CountPicker from "../../components/CountPicker.svelte";
  import StartBar from "../../components/StartBar.svelte";
  import { btn, card } from "../../components/buttons";
  import { formatRemaining } from "../../domain/format";
  import { pickReview, resolveCount } from "../../domain/picker";
  import {
    allRoundsRange,
    compactRange,
    resolveRange,
  } from "../../domain/kanji/range";
  import type { RangeSpec } from "../../domain/types";
  import { questions } from "../../state/kanji/questions.svelte";
  import RangePicker from "./RangePicker.svelte";
  import { history } from "../../state/kanji/history.svelte";
  import { launcher } from "../../state/launcher.svelte";
  import { practicePlan } from "../../state/kanji/practice-plan.svelte";
  import { router } from "../../state/router.svelte";
  import { settings } from "../../state/settings.svelte";

  /** 復習の出題（仕様書 6.3）。連続正解の少ないもの、間違いの多いものを優先 */
  let wanted = $state(settings.value.lastCount);
  const allEntries = $derived([...history.review.values()]);
  // 復習リストにある問題（範囲の選択肢はこの中の回だけ）
  const reviewQuestions = $derived(
    questions.list.filter((q) => history.review.has(q.id)),
  );
  // 範囲。null は「すべての回」
  let chosen = $state.raw<RangeSpec | null>(null);
  const range = $derived(chosen ?? allRoundsRange(reviewQuestions));
  const inRange = $derived(new Set(resolveRange(reviewQuestions, range)));
  const entries = $derived(allEntries.filter((e) => inRange.has(e.questionId)));
  const count = $derived(resolveCount(wanted, entries.length));
  const breakdown = $derived(history.breakdownIn(questions.scope));

  async function start() {
    if (count === 0) return;
    await launcher.launch(
      pickReview(entries, count, Math.random),
      "review",
      range,
    );
  }

  /** これから復習する問題を、見ながら書いて練習してから復習を始める */
  // 途中の回があるときは、練習を始める前に破棄してよいかを聞く（練習のあとでは遅い）
  async function practiceThenStart() {
    if (count === 0) return;
    const ids = pickReview(entries, count, Math.random);
    const picked = new Set(ids);
    const snapshot = range;
    await launcher.beforeNewQuiz(() => {
      practicePlan.set({
        kind: "review",
        // 練習は問題の並び順、復習はばらばらの順で出す
        questionIds: questions.list
          .filter((q) => picked.has(q.id))
          .map((q) => q.id),
        retry: { questionIds: ids, mode: "review", range: snapshot },
      });
      router.go("practice");
    });
  }
</script>

<div class="mx-auto max-w-2xl space-y-6 p-4 pb-0">
  <ScreenHeader title="復習する" back="#/kanji">
    <TestBadge />
  </ScreenHeader>

  {#if allEntries.length}
    <section class={card}>
      <p class="mb-1">
        復習リスト: <strong
          >{questions.selectedTests
            ? reviewQuestions.length
            : allEntries.length}</strong
        > 件
      </p>
      {#if breakdown.length > 1}
        <p
          class="text-sm break-keep text-stone-500"
          data-testid="review-remaining"
        >
          外れるまで {formatRemaining(breakdown)}
        </p>
        <p class="mt-2 text-sm text-stone-500">
          別々の回で {breakdown.length} 回続けて正解すると、リストから外れます。
        </p>
      {:else}
        <p class="mt-2 text-sm text-stone-500">
          次に正解すると、リストから外れます。
        </p>
      {/if}
      <a href="#/practice" class="mt-3 inline-block underline"
        >採点せずに、見ながら書いて練習する</a
      >
    </section>

    <section class={card}>
      <h2 class="mb-3 text-lg font-bold">復習する範囲</h2>
      <RangePicker
        questions={reviewQuestions}
        {range}
        onchange={(r) => (chosen = r)}
      />
      <p class="mt-4 text-stone-600">
        範囲: {compactRange(range)} ／
        <strong data-testid="range-count">{entries.length}</strong> 問
      </p>
    </section>
    <section class={card}>
      <h2 class="mb-3 text-lg font-bold">問題数</h2>
      <CountPicker
        value={wanted}
        max={entries.length}
        onchange={(n) => (wanted = n)}
      />
    </section>
    <StartBar>
      <button
        class={btn.secondary}
        disabled={count === 0}
        onclick={practiceThenStart}>練習してから復習する</button
      >
      <button class={btn.primary} disabled={count === 0} onclick={start}
        >{count} 問で復習を始める</button
      >
    </StartBar>
  {:else}
    <p class="text-stone-600">
      復習する問題はありません。×が付いた問題がここに入ります。
    </p>
    <a href="#/practice" class={btn.secondary}>練習する</a>
  {/if}
</div>
