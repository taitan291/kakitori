<script lang="ts">
  import type { Snippet } from "svelte";
  import { card } from "./buttons";

  /** 統計の数字のカード（漢字・英単語の統計で共通） */
  interface Props {
    label: string;
    /** 大きく出す値。children を渡したときは使わない */
    value?: string | number;
    testid?: string;
    class?: string;
    children?: Snippet;
  }
  let { label, value, testid, class: cls = "", children }: Props = $props();
</script>

<div class="{card} {cls}">
  <p class="text-sm text-stone-500">{label}</p>
  {#if children}
    {@render children()}
  {:else}
    <p class="text-2xl font-bold" data-testid={testid}>{value}</p>
  {/if}
</div>
