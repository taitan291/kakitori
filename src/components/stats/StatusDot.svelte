<script lang="ts">
  import { STATUS_LABEL, type ItemStatus } from "../../domain/progress";

  /** 状態の色（帯と同じ色） */
  const STATUS_COLOR: Record<ItemStatus, string> = {
    known: "bg-emerald-600",
    review: "bg-amber-500",
    fresh: "bg-stone-300",
  };
  let { status, count }: { status: ItemStatus; count?: number } = $props();
</script>

<span class="inline-flex items-center gap-1 whitespace-nowrap"
  ><span class="inline-block size-2.5 rounded-full {STATUS_COLOR[status]}"
  ></span>{STATUS_LABEL[status]}{#if count !== undefined}&nbsp;<span
      data-testid="stats-{status}">{count}</span
    >{/if}</span
>
