<script lang="ts" generics="T extends StatItem">
  import type { Snippet } from "svelte";
  import { btn, card } from "../buttons";
  import { DEFAULT_CONFIG } from "../../domain/config";
  import type { StatItem } from "../../domain/progress";
  import ItemRow from "./ItemRow.svelte";

  /**
   * 苦手（最後が×のものを先に）。まとめでは上の数件だけ、苦手のタブでは全部を選んで出題・練習できる。
   * 漢字・英単語で共通
   */
  interface Props {
    items: readonly T[];
    label: Snippet<[T]>;
    /** 何と呼ぶか（漢字・単語） */
    noun: string;
    /** まとめに出すときの件数。指定しなければ全部を、選べる形で出す */
    limit?: number;
    /** 出題のボタンの言葉（出題・小テスト） */
    startVerb: string;
    /** 1回に出す問題数の上限 */
    startMax: number;
    onstart: (ids: string[]) => void;
    onpractice: (ids: string[]) => void;
    onmore?: () => void;
  }
  let {
    items,
    label,
    noun,
    limit,
    startVerb,
    startMax,
    onstart,
    onpractice,
    onmore,
  }: Props = $props();
  const selectable = $derived(limit === undefined);
  const shown = $derived(limit === undefined ? items : items.slice(0, limit));
  let selected = $state<string[]>([]);
  const targets = $derived(selectable ? selected : shown.map((s) => s.id));
</script>

<section class="{card} space-y-2" data-testid="stats-weak">
  <h2 class="flex items-baseline justify-between font-bold">
    苦手な{noun}{#if items.length}<span
        class="text-xs font-normal text-stone-500"
        >{items.length}件・最後に×だったものが先</span
      >{/if}
  </h2>
  {#if items.length}
    {#if selectable}
      <div class="flex flex-wrap gap-2">
        <button
          class={btn.small}
          onclick={() => (selected = items.map((s) => s.id))}>全部選ぶ</button
        >
        <button class={btn.small} onclick={() => (selected = [])}
          >選択を外す</button
        >
      </div>
    {/if}
    <ul class="divide-y divide-stone-100" data-testid="weak-list">
      {#each shown as s (s.id)}
        <li>
          {#if selectable}
            <label class="flex min-h-12 items-center gap-3 py-1.5">
              <input
                type="checkbox"
                class="size-5 shrink-0"
                value={s.id}
                bind:group={selected}
              />
              <ItemRow item={s} {label} />
            </label>
          {:else}
            <div class="flex min-h-12 items-center gap-3 py-1.5">
              <ItemRow item={s} {label} />
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    {#if onmore && items.length > shown.length}
      <button class="text-sm underline" onclick={onmore}
        >ほかの {items.length - shown.length} 件も見る</button
      >
    {/if}
    <div class="flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
      <button
        class={btn.primary}
        disabled={!targets.length}
        onclick={() => onstart([...targets])}
        >{selectable
          ? targets.length > startMax
            ? `選んだ ${targets.length} 件から${startMax}問`
            : `選んだ ${targets.length} 件で${startVerb}`
          : `この苦手で${startVerb}`}</button
      >
      <button
        class={btn.secondary}
        disabled={!targets.length}
        onclick={() => onpractice([...targets])}>練習する</button
      >
    </div>
  {:else}
    <p class="text-stone-500">
      {DEFAULT_CONFIG.weakMinAttempts}回以上解いて、一度でも間違えた{noun}がここに並びます。
    </p>
  {/if}
</section>
