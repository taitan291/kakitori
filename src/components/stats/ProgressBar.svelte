<script lang="ts">
  import type { Progress } from "../../domain/progress";

  /** 「覚えた／復習中／まだ」の帯（漢字・英単語の統計で共通） */
  let { progress, thin = false }: { progress: Progress; thin?: boolean } =
    $props();
  const pct = (n: number) =>
    progress.total ? `${(n / progress.total) * 100}%` : "0%";
</script>

<div
  class="flex w-full overflow-hidden rounded-full bg-stone-200 {thin
    ? 'h-2.5'
    : 'h-3.5'}"
  role="img"
  aria-label="覚えた {progress.known}、復習中 {progress.review}、まだ {progress.fresh}"
>
  <div class="flex w-full origin-left animate-grow-x">
    <div class="bg-emerald-600" style:width={pct(progress.known)}></div>
    <div class="bg-amber-500" style:width={pct(progress.review)}></div>
  </div>
</div>
