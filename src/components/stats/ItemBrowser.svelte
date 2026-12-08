<script lang="ts" generics="T extends StatItem">
  import type { Snippet } from "svelte";
  import { card } from "../buttons";
  import {
    sortItems,
    STATUS_LABEL,
    type GroupSection,
    type ItemSortKey,
    type ItemStatus,
    type StatItem,
  } from "../../domain/progress";
  import ItemRow from "./ItemRow.svelte";

  /** 1つずつの一覧（範囲のすべて。回・状態・文字で絞り、並べ替える）。漢字・英単語で共通 */
  interface Props {
    items: readonly T[];
    label: Snippet<[T]>;
    /** 回（小テスト）で絞るための区切り */
    sections: readonly GroupSection[];
    /** 回の呼び名（回・小テスト） */
    groupNoun: string;
    matches: (item: T, query: string) => boolean;
    placeholder: string;
  }
  let { items, label, sections, groupNoun, matches, placeholder }: Props =
    $props();

  const sorts: [ItemSortKey, string][] = [
    ["order", "問題の順"],
    ["rate", "正答率の低い順"],
    ["wrong", "×の多い順"],
    ["total", "解いた回数の多い順"],
  ];
  let group = $state("");
  let status = $state<ItemStatus | "">("");
  let query = $state("");
  let sortKey = $state<ItemSortKey>("order");
  let reverse = $state(false);

  const rows = $derived(sections.flatMap((s) => s.rows));
  const groupIds = $derived(
    group ? new Set(rows.find((r) => r.key === group)?.ids ?? []) : null,
  );
  const shown = $derived(
    sortItems(
      items.filter(
        (s) =>
          (!groupIds || groupIds.has(s.id)) &&
          (!status || s.status === status) &&
          matches(s, query.trim()),
      ),
      sortKey,
      reverse,
    ),
  );
  /** 一度に並べる数（長い範囲でも重くならないように） */
  const PAGE = 200;
  let limit = $state(PAGE);
  const filtered = $derived(group !== "" || status !== "" || query !== "");
  const select =
    "min-h-11 rounded-lg border border-stone-300 bg-white px-2 text-base";
</script>

<section class="{card} space-y-3" data-testid="stats-items">
  <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
    <select
      class={select}
      bind:value={group}
      aria-label="{groupNoun}で絞り込む"
    >
      <option value="">すべての{groupNoun}</option>
      {#each sections as s (s.key)}
        {#if s.title}
          <optgroup label={s.title}>
            {#each s.rows as r (r.key)}<option value={r.key}>{r.label}</option
              >{/each}
          </optgroup>
        {:else}
          {#each s.rows as r (r.key)}<option value={r.key}>{r.label}</option
            >{/each}
        {/if}
      {/each}
    </select>
    <select class={select} bind:value={status} aria-label="状態で絞り込む">
      <option value="">すべての状態</option>
      {#each ["known", "review", "fresh"] as const as k (k)}<option value={k}
          >{STATUS_LABEL[k]}</option
        >{/each}
    </select>
    <select class={select} bind:value={sortKey} aria-label="並べ替え">
      {#each sorts as [k, l] (k)}<option value={k}>{l}</option>{/each}
    </select>
    <label class="flex min-h-11 items-center gap-2 text-sm"
      ><input
        type="checkbox"
        class="size-5"
        bind:checked={reverse}
      />逆の順</label
    >
  </div>
  <input
    type="search"
    class="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3"
    {placeholder}
    aria-label={placeholder}
    bind:value={query}
  />
  <p class="flex items-center gap-3 text-sm text-stone-500">
    <span data-testid="filter-count">{shown.length} / {items.length} 件</span>
    {#if filtered}
      <button
        class="underline"
        onclick={() => {
          group = "";
          status = "";
          query = "";
        }}>絞り込みを外す</button
      >
    {/if}
  </p>
  <ul class="divide-y divide-stone-100" data-testid="item-list">
    {#each shown.slice(0, limit) as s (s.id)}
      <li
        class="flex min-h-12 items-center gap-3 py-1.5"
        data-testid="item-row"
      >
        <ItemRow item={s} {label} showStatus />
      </li>
    {:else}
      <li class="py-2 text-stone-500">条件に合うものがありません</li>
    {/each}
  </ul>
  {#if shown.length > limit}
    <button class="text-sm underline" onclick={() => (limit += PAGE)}
      >続きを見る（あと {shown.length - limit} 件）</button
    >
  {/if}
</section>
