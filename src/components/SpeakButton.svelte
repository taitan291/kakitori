<script lang="ts">
  import Icon from "./Icon.svelte";
  import { canSpeak, speak } from "../state/speech";

  /**
   * 英語を読み上げるボタン（🔊）。読み上げに対応していない端末では出さない。
   * label は読み上げソフト・ツールチップ向けの名前。
   */
  let {
    text,
    label,
    class: cls = "",
  }: { text: string; label: string; class?: string } = $props();
</script>

{#if canSpeak()}
  <button
    type="button"
    class="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-stone-600 hover:bg-stone-200 active:bg-stone-300 {cls}"
    aria-label={label}
    title={label}
    data-testid="speak"
    onclick={() => speak(text)}><Icon name="speak" class="size-6" /></button
  >
{/if}
