<script lang="ts">
  import ScreenHeader from "../../components/ScreenHeader.svelte";
  import TestBadge from "./TestBadge.svelte";
  import CountPicker from "../../components/CountPicker.svelte";
  import StartBar from "../../components/StartBar.svelte";
  import { btn, card } from "../../components/buttons";
  import {
    pickPrioritized,
    pickRandom,
    priorityIds,
    resolveCount,
  } from "../../domain/picker";
  import { listRounds } from "../../domain/kanji/questions";
  import {
    describeRange,
    resolveRange,
    restoreRange,
  } from "../../domain/kanji/range";
  import type { RangeSpec } from "../../domain/types";
  import { latestResults } from "../../domain/review";
  import { history } from "../../state/kanji/history.svelte";
  import { launcher } from "../../state/launcher.svelte";
  import { questions } from "../../state/kanji/questions.svelte";
  import { settings } from "../../state/settings.svelte";
  import RangePicker from "./RangePicker.svelte";

  // 前回始めたときの範囲から始める（初めてなら、すべての回）。null はまだ変えていない
  let chosen = $state.raw<RangeSpec | null>(null);
  const range = $derived(
    chosen ??
      restoreRange(
        questions.list,
        settings.value.lastRange,
        settings.value.lastKnownRounds,
      ),
  );
  let wanted = $state(settings.value.lastCount);

  const ids = $derived(resolveRange(questions.list, range));
  const count = $derived(resolveCount(wanted, ids.length));

  // 最後の解答が × の問題・まだ解いていない問題を、それぞれ優先できる
  let prioritizeWrong = $state(settings.value.prioritizeWrong);
  let prioritizeUnanswered = $state(settings.value.prioritizeUnanswered);
  const latest = $derived(latestResults(history.attempts));
  const priority = $derived(priorityIds(ids, latest));
  const prioritySet = $derived(
    new Set([
      ...(prioritizeWrong ? priority.wrong : []),
      ...(prioritizeUnanswered ? priority.unanswered : []),
    ]),
  );
  const anyPriority = $derived(prioritizeWrong || prioritizeUnanswered);

  async function start() {
    if (count === 0) return;
    const snapshot = structuredClone(range);
    settings.update({
      lastRange: snapshot,
      lastKnownRounds: listRounds(questions.list),
      lastCount: wanted,
      prioritizeWrong,
      prioritizeUnanswered,
    });
    const picked = anyPriority
      ? pickPrioritized(ids, count, prioritySet, Math.random)
      : pickRandom(ids, count, Math.random);
    await launcher.launch(picked, "normal", snapshot);
  }
</script>

<div class="mx-auto max-w-3xl space-y-6 p-4 pb-0">
  <ScreenHeader title="出題の設定" back="#/kanji">
    <TestBadge />
  </ScreenHeader>

  <section class={card}>
    <h2 class="mb-3 text-lg font-bold">出題範囲</h2>
    <RangePicker
      questions={questions.list}
      {range}
      onchange={(r) => (chosen = r)}
    />
    <p class="mt-4 text-stone-600">
      範囲: {describeRange(range)} ／
      <strong data-testid="range-count">{ids.length}</strong> 問
    </p>
  </section>

  <section class={card}>
    <h2 class="mb-3 text-lg font-bold">問題数</h2>
    <CountPicker
      value={wanted}
      max={ids.length}
      onchange={(n) => (wanted = n)}
    />
  </section>

  <section class={card}>
    <h2 class="mb-3 text-lg font-bold">出し方</h2>
    {#snippet toggle(on: boolean, label: string, flip: () => void)}
      <button
        type="button"
        role="switch"
        aria-checked={on}
        class="flex min-h-11 items-center gap-3 text-left"
        onclick={flip}
      >
        <span
          class="relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors {on
            ? 'bg-stone-900'
            : 'bg-stone-300'}"
          aria-hidden="true"
          ><span
            class="absolute top-1 size-5 rounded-full bg-white transition-all {on
              ? 'left-6'
              : 'left-1'}"
          ></span></span
        >
        <span>{label}</span>
      </button>
    {/snippet}
    <div class="space-y-1">
      {@render toggle(
        prioritizeWrong,
        "間違えた問題を優先",
        () => (prioritizeWrong = !prioritizeWrong),
      )}
      {@render toggle(
        prioritizeUnanswered,
        "まだ解いていない問題を優先",
        () => (prioritizeUnanswered = !prioritizeUnanswered),
      )}
    </div>
    <p class="mt-2 text-sm text-stone-500" data-testid="priority-count">
      範囲の中で、最後に間違えた問題 {priority.wrong.length} 問・まだ解いていない問題
      {priority.unanswered.length} 問。{anyPriority
        ? "オンにした問題から先に選び、足りない分は残りから選びます。"
        : "オフのときは範囲の中から均等に選びます。"}
    </p>
    <div class="mt-4 border-t border-stone-200 pt-3">
      {@render toggle(settings.value.gradeEach, "1問ずつ採点する", () =>
        settings.update({ gradeEach: !settings.value.gradeEach }),
      )}
      <p class="mt-1 text-sm text-stone-500">
        {settings.value.gradeEach
          ? "1問書くたびに「答え合わせ」で正しい漢字を見て、その場で○×を付けます。"
          : "全部書いてから、最後にまとめて採点します。"}
      </p>
    </div>
  </section>

  <StartBar>
    <button class={btn.primary} disabled={count === 0} onclick={() => start()}>
      {count} 問で始める
    </button>
  </StartBar>
</div>
