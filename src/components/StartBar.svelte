<script lang="ts">
  import type { Snippet } from "svelte";

  /**
   * 「〜問で始める」などのボタンを、画面の下に固定して出す。
   * 設定が長くても、下まで動かさずに始められる。スマホでは横いっぱい、広い画面では右寄せ。
   * 主のボタンを最後に置く（スマホでは一番上、広い画面では一番右に来る）。
   */
  let { children }: { children: Snippet } = $props();
</script>

<div
  class="sticky bottom-0 z-10 -mx-4 border-t border-stone-200 bg-stone-50/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm"
>
  <div
    class="mx-auto flex flex-col-reverse gap-2 *:max-sm:w-full sm:flex-row sm:justify-end"
  >
    {@render children()}
  </div>
</div>
