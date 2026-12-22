<script lang="ts" generics="K extends string">
  /** 画面の中の切り替え（統計の「苦手な漢字 / 漢字ごと / 回ごと」など。漢字・英単語で共通） */
  interface Props {
    tabs: readonly (readonly [K, string])[];
    value: K;
    onchange: (k: K) => void;
  }
  let { tabs, value, onchange }: Props = $props();
</script>

<div class="flex flex-wrap gap-2" role="tablist">
  {#each tabs as [k, label] (k)}
    <button
      role="tab"
      aria-selected={value === k}
      class="min-h-11 press rounded-lg border px-4 {value === k
        ? 'border-stone-900 bg-stone-900 text-white'
        : 'border-stone-300 bg-white'}"
      onclick={() => onchange(k)}>{label}</button
    >
  {/each}
</div>
