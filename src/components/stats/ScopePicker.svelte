<script lang="ts">
  /**
   * 統計の大カテゴリ（漢字はテスト、英単語は定期テスト）を選ぶ（2026-12-21〜）。
   * 選んだものだけで、まとめ・苦手・1つずつを数える
   */
  interface Props {
    /** [値, 名前]（新しいテストが先。最後に「すべて」） */
    options: readonly (readonly [string, string])[];
    value: string;
    onchange: (value: string) => void;
  }
  let { options, value, onchange }: Props = $props();
</script>

<div
  class="flex flex-wrap gap-2"
  role="radiogroup"
  aria-label="統計の範囲"
  data-testid="stats-scope"
>
  {#each options as [k, label] (k)}
    <button
      role="radio"
      aria-checked={value === k}
      class="min-h-11 press rounded-full border px-4 text-sm {value === k
        ? 'border-stone-900 bg-stone-900 text-white'
        : 'border-stone-300 bg-white text-stone-700'}"
      onclick={() => onchange(k)}>{label}</button
    >
  {/each}
</div>
