<script lang="ts" generics="T extends StatItem">
  import type { Snippet } from "svelte";
  import { formatRate } from "../../domain/format";
  import type { StatItem } from "../../domain/progress";
  import HistoryMarks from "./HistoryMarks.svelte";
  import StatusDot from "./StatusDot.svelte";

  /** 統計の1行（字・単語、○×の履歴、正答率）。スマホでも横にはみ出さない */
  interface Props {
    item: T;
    label: Snippet<[T]>;
    /** 状態（覚えた・復習中・まだ）を出すか */
    showStatus?: boolean;
  }
  let { item, label, showStatus = false }: Props = $props();
</script>

<span class="min-w-0 flex-1">{@render label(item)}</span>
{#if item.total}
  <span class="flex shrink-0 flex-col items-end gap-0.5">
    <HistoryMarks history={item.history} />
    <span class="text-xs text-stone-500"
      >{#if showStatus}<StatusDot status={item.status} />・{/if}{formatRate(
        item.rate,
      )}（{item.correct}/{item.total}）</span
    >
  </span>
{:else if showStatus}
  <span class="shrink-0 text-xs text-stone-500"
    ><StatusDot status={item.status} /></span
  >
{/if}
