<script lang="ts">
  import { card } from "../buttons";
  import { nightLabel, type Night } from "../../domain/progress";

  /** 夜ごとの推移（勉強した夜だけを並べる。日の間隔は使わない） */
  let { nights, unit }: { nights: readonly Night[]; unit: string } = $props();
  const max = $derived(Math.max(1, ...nights.map((n) => n.total)));
  const last = $derived(nights[nights.length - 1]);
</script>

<section class="{card} space-y-2" data-testid="stats-nights">
  <h2 class="flex items-baseline justify-between font-bold">
    夜ごと<span class="text-xs font-normal text-stone-500"
      >勉強した夜だけ・夜中の4時までは前の夜</span
    >
  </h2>
  {#if nights.length}
    <div class="flex h-28 items-end gap-2">
      {#each nights as n (n.date)}
        <div
          class="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
          aria-label="{nightLabel(
            n.date,
          )} {n.total}{unit}中 {n.correct}{unit}正解"
          role="img"
        >
          <span class="text-xs text-stone-500">{n.correct}/{n.total}</span>
          <div
            class="flex w-full max-w-12 origin-bottom animate-grow-y flex-col justify-end overflow-hidden rounded-t-md bg-red-200"
            style:height="{(n.total / max) * 100}%"
          >
            <div
              class="bg-emerald-600"
              style:height="{n.total ? (n.correct / n.total) * 100 : 0}%"
            ></div>
          </div>
          <span class="text-xs text-stone-600">{nightLabel(n.date)}</span>
        </div>
      {/each}
    </div>
    <p class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <span class="inline-flex items-center gap-1"
        ><span class="inline-block size-2.5 rounded-full bg-emerald-600"
        ></span>○</span
      >
      <span class="inline-flex items-center gap-1"
        ><span class="inline-block size-2.5 rounded-full bg-red-200"
        ></span>×</span
      >
      {#if last}
        <span class="text-stone-700" data-testid="stats-gained"
          >{nights.length > 1 ? "前の夜より" : "この夜で"}
          {last.gained >= 0 ? "+" : ""}{last.gained}{unit} 覚えた</span
        >
      {/if}
    </p>
  {:else}
    <p class="text-stone-500">まだ記録がありません</p>
  {/if}
</section>
