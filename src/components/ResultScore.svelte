<script lang="ts">
  import { Tween } from "svelte/motion";
  import { cubicOut } from "svelte/easing";
  import { reducedMotion } from "./motion";

  /**
   * 結果画面の点数のカード（漢字・英単語で共通。2026-12-08 ユーザー要望「統一感」）。
   * 上に何をしたか、真ん中に「正解 / 問題数」、下に ○ と × の数と正答率。
   */
  interface Props {
    /** 何をしたか（漢字・復習、A 空欄（4択）・1〜25 など） */
    title: string;
    correct: number;
    total: number;
  }
  let { title, correct, total }: Props = $props();
  const wrong = $derived(total - correct);
  const rate = $derived(total ? Math.round((correct / total) * 100) : 0);
  // 正解の数は 0 から数え上げる
  const count = new Tween(0, { duration: 500, easing: cubicOut });
  $effect(() => {
    void count.set(correct, reducedMotion() ? { duration: 0 } : {});
  });
</script>

<div
  class="animate-pop-in rounded-2xl border-2 border-stone-900 bg-white p-5 text-center"
>
  <p class="text-sm font-bold text-stone-500" data-testid="result-title">
    {title}
  </p>
  <p class="text-6xl font-black" data-testid="score">
    {Math.round(count.current)}<span class="ml-1 text-2xl text-stone-500"
      >/ {total}</span
    >
  </p>
  <p
    class="mt-1 flex justify-center gap-4 text-lg"
    data-testid="result-marks"
    aria-label="正解 {correct}、不正解 {wrong}、正答率 {rate}%"
  >
    <span
      class="animate-rise font-bold text-emerald-700 [animation-delay:150ms]"
      >○ {correct}</span
    >
    <span class="animate-rise font-bold text-red-700 [animation-delay:250ms]"
      >× {wrong}</span
    >
    <span class="animate-rise [animation-delay:350ms]">{rate}%</span>
  </p>
</div>
