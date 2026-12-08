<script lang="ts">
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
</script>

<div class="rounded-2xl border-2 border-stone-900 bg-white p-5 text-center">
  <p class="text-sm font-bold text-stone-500" data-testid="result-title">
    {title}
  </p>
  <p class="text-6xl font-black" data-testid="score">
    {correct}<span class="ml-1 text-2xl text-stone-500">/ {total}</span>
  </p>
  <p
    class="mt-1 flex justify-center gap-4 text-lg"
    data-testid="result-marks"
    aria-label="正解 {correct}、不正解 {wrong}、正答率 {rate}%"
  >
    <span class="font-bold text-emerald-700">○ {correct}</span>
    <span class="font-bold text-red-700">× {wrong}</span>
    <span>{rate}%</span>
  </p>
</div>
