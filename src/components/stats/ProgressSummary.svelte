<script lang="ts">
  import type { Snippet } from "svelte";
  import { card } from "../buttons";
  import { formatRate } from "../../domain/format";
  import type { Progress } from "../../domain/progress";
  import type { Tally } from "../../domain/tally";
  import ProgressBar from "./ProgressBar.svelte";
  import StatusDot from "./StatusDot.svelte";

  /** 統計の一番上の要約: 範囲の中で覚えた数と「覚えた／復習中／まだ」の帯 */
  interface Props {
    progress: Progress;
    /** 数え方（問・語） */
    unit: string;
    /** 範囲の中のこれまでの解答 */
    answered: Tally;
    actions?: Snippet;
  }
  let { progress, unit, answered, actions }: Props = $props();
</script>

<section class="{card} space-y-2" data-testid="stats-summary">
  <p class="text-sm text-stone-500">範囲 {progress.total}{unit}</p>
  <p class="text-3xl font-bold">
    {progress.known}<span class="text-base font-normal text-stone-600"
      >{unit} 覚えた{#if progress.total}（{formatRate(
          progress.known / progress.total,
        )}）{/if}</span
    >
  </p>
  <ProgressBar {progress} />
  <p class="flex flex-wrap gap-x-4 gap-y-1 text-sm">
    <StatusDot status="known" count={progress.known} />
    <StatusDot status="review" count={progress.review} />
    <StatusDot status="fresh" count={progress.fresh} />
  </p>
  <p class="text-sm text-stone-500">
    これまで <span data-testid="stats-answered">{answered.total}</span>
    回解答・正答率
    <span data-testid="stats-rate"
      >{answered.total ? formatRate(answered.rate) : "—"}</span
    >
  </p>
  {#if actions}
    <div class="flex flex-col gap-2 pt-1">
      {@render actions()}
    </div>
  {/if}
</section>
