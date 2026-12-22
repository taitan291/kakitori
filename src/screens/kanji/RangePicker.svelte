<script lang="ts">
  import { listRounds } from "../../domain/kanji/questions";
  import { resolveRange } from "../../domain/kanji/range";
  import { groupRoundsByTest, testLabel } from "../../domain/tests";
  import { questions as data } from "../../state/kanji/questions.svelte";
  import type { Question, QuestionRef, RangeSpec } from "../../domain/types";
  import { btn } from "../../components/buttons";
  import Icon from "../../components/Icon.svelte";

  /** 出題範囲の指定（仕様書 9.4）。回の選択と「始まり〜終わり」を足し合わせられる */
  let {
    questions,
    range,
    onchange,
  }: {
    questions: Question[];
    range: RangeSpec;
    onchange: (r: RangeSpec) => void;
  } = $props();

  const rounds = $derived(listRounds(questions));
  /** 回を定期テストごとに区切る（仕様書 9.6）。テストが1つだけなら区切らない */
  const groups = $derived(groupRoundsByTest(rounds, data.tests));
  const grouped = $derived(groups.length > 1);
  const countIn = (round: number) =>
    questions.filter((q) => q.round === round).length;
  const numbersOf = (round: number) =>
    questions.filter((q) => q.round === round).map((q) => q.number);

  let fromRound = $state(0);
  let fromNumber = $state(0);
  let toRound = $state(0);
  let toNumber = $state(0);

  $effect(() => {
    if (!fromRound && rounds.length) {
      fromRound = rounds[0]!;
      toRound = rounds[0]!;
    }
  });
  $effect(() => {
    const ns = numbersOf(fromRound);
    if (!ns.includes(fromNumber)) fromNumber = ns[0] ?? 0;
  });
  $effect(() => {
    const ns = numbersOf(toRound);
    if (!ns.includes(toNumber)) toNumber = ns[ns.length - 1] ?? 0;
  });

  function toggleRound(r: number) {
    const has = range.rounds.includes(r);
    onchange({
      ...range,
      rounds: has
        ? range.rounds.filter((x) => x !== r)
        : [...range.rounds, r].sort((a, b) => a - b),
    });
  }

  const allOn = $derived(
    rounds.length > 0 && rounds.every((r) => range.rounds.includes(r)),
  );
  const someOn = $derived(rounds.some((r) => range.rounds.includes(r)));

  function setAll(on: boolean) {
    onchange({ ...range, rounds: on ? [...rounds] : [] });
  }

  /** そのテストの回をまとめて選ぶ・外す */
  function setGroup(group: readonly number[], on: boolean) {
    const rest = range.rounds.filter((r) => !group.includes(r));
    onchange({
      ...range,
      rounds: on ? [...rest, ...group].sort((a, b) => a - b) : rest,
    });
  }

  function addSpan() {
    const from: QuestionRef = { round: fromRound, number: fromNumber };
    const to: QuestionRef = { round: toRound, number: toNumber };
    onchange({ ...range, spans: [...range.spans, { from, to }] });
  }

  function removeSpan(i: number) {
    onchange({ ...range, spans: range.spans.filter((_, j) => j !== i) });
  }

  const spanCount = (s: RangeSpec["spans"][number]) =>
    resolveRange(questions, { spans: [s], rounds: [] }).length;
  const select =
    "min-h-11 rounded-lg border border-stone-300 bg-white px-2 text-base";
</script>

<div class="space-y-4">
  <fieldset>
    <legend class="sr-only">回を選ぶ</legend>
    <label class="flex min-h-11 w-fit items-center gap-2">
      <input
        type="checkbox"
        class="size-5"
        checked={allOn}
        indeterminate={someOn && !allOn}
        onchange={(e) => setAll(e.currentTarget.checked)}
      />
      すべての回
    </label>
    {#if grouped}
      <div class="space-y-4">
        {#each groups as g (g.test?.id ?? "")}
          {@const gAll = g.rounds.every((r) => range.rounds.includes(r))}
          {@const gSome = g.rounds.some((r) => range.rounds.includes(r))}
          <div class="border-t border-stone-200 pt-2" data-testid="round-group">
            <label class="mb-1 flex min-h-11 w-fit items-center gap-2">
              <input
                type="checkbox"
                class="size-5"
                checked={gAll}
                indeterminate={gSome && !gAll}
                onchange={(e) => setGroup(g.rounds, e.currentTarget.checked)}
              />
              <span class="font-bold"
                >{g.test ? testLabel(g.test) : "その他の回"}</span
              >
            </label>
            {@render roundButtons(g.rounds)}
          </div>
        {/each}
      </div>
    {:else}
      {@render roundButtons(rounds)}
    {/if}
  </fieldset>

  <!-- 使うことの少ない「何回の何番から」は、たたんでおく。足した範囲があれば開いて見せる -->
  <details class="border-t border-stone-200 pt-2" open={range.spans.length > 0}>
    <summary class="flex min-h-11 cursor-pointer items-center gap-1"
      ><Icon
        name="next"
        class="chev size-5 text-stone-400"
      />始まりと終わりを指定</summary
    >
    <div class="flex flex-wrap items-center gap-2 pt-1">
      <select class={select} bind:value={fromRound} aria-label="始まりの回">
        {@render roundOptions()}
      </select>
      <select class={select} bind:value={fromNumber} aria-label="始まりの番号">
        {#each numbersOf(fromRound) as n (n)}<option value={n}>{n}番</option
          >{/each}
      </select>
      <span>〜</span>
      <select class={select} bind:value={toRound} aria-label="終わりの回">
        {@render roundOptions()}
      </select>
      <select class={select} bind:value={toNumber} aria-label="終わりの番号">
        {#each numbersOf(toRound) as n (n)}<option value={n}>{n}番</option
          >{/each}
      </select>
      <button type="button" class={btn.small} onclick={addSpan}
        >範囲を足す</button
      >
    </div>
    {#if range.spans.length}
      <ul class="mt-3 space-y-2">
        {#each range.spans as s, i (i)}
          <li class="flex items-center gap-3">
            <span
              >第{s.from.round}回{s.from.number}番〜第{s.to.round}回{s.to
                .number}番（{spanCount(s)}問）</span
            >
            <button
              type="button"
              class="{btn.small} text-sm"
              onclick={() => removeSpan(i)}>外す</button
            >
          </li>
        {/each}
      </ul>
    {/if}
  </details>
</div>

{#snippet roundButtons(list: readonly number[])}
  <div class="grid grid-cols-3 gap-2 sm:grid-cols-6">
    {#each list as r (r)}
      {@const on = range.rounds.includes(r)}
      <button
        type="button"
        class="min-h-11 press rounded-lg border px-1 whitespace-nowrap {on
          ? 'border-stone-900 bg-stone-900 text-white'
          : 'border-stone-300 bg-white'}"
        aria-pressed={on}
        onclick={() => toggleRound(r)}
      >
        第{r}回 <span class="text-xs opacity-70">{countIn(r)}問</span>
      </button>
    {/each}
  </div>
{/snippet}

{#snippet roundOptions()}
  {#if grouped}
    {#each groups as g (g.test?.id ?? "")}
      <optgroup label={g.test ? testLabel(g.test) : "その他の回"}>
        {#each g.rounds as r (r)}<option value={r}>第{r}回</option>{/each}
      </optgroup>
    {/each}
  {:else}
    {#each rounds as r (r)}<option value={r}>第{r}回</option>{/each}
  {/if}
{/snippet}

<style>
  details[open] > summary :global(.chev) {
    transform: rotate(90deg);
  }
  summary::-webkit-details-marker {
    display: none;
  }
</style>
