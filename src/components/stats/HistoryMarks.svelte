<script lang="ts">
  /** ○×の履歴（新しいものを右に、最後の max 個） */
  let { history, max = 8 }: { history: readonly boolean[]; max?: number } =
    $props();
  const shown = $derived(history.slice(-max));
</script>

<span
  class="font-mono text-sm tracking-tight whitespace-nowrap"
  aria-label="最近の結果 {shown.map((h) => (h ? '○' : '×')).join('')}"
  >{#each shown as h, i (i)}<span
      class={h ? "text-emerald-700" : "text-red-700"}>{h ? "○" : "×"}</span
    >{/each}</span
>
