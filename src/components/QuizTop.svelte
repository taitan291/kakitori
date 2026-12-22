<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";
  import { btn } from "./buttons";

  /**
   * 出題中の上のバー（漢字・英単語・練習で共通。2026-12-08 ユーザー要望「統一感」）。
   * 左から ✕（やめる）・「1 / 10」・進みぐあいの棒・何の問題か。
   * 画面のキーボードが出ている間（soft-keyboard.ts）は、棒と何の問題かを隠して1行に収める。
   */
  interface Props {
    /** ✕ を押したとき */
    onquit: () => void;
    /** ✕ の読み上げ名（中断・やめる など） */
    quitLabel?: string;
    /** いま何問目か（1から） */
    current: number;
    total: number;
    /** 終わった問題の数（棒の長さ）。なければ current - 1 */
    done?: number;
    /** 右に出す小さい文字（第49回 3番・A 空欄（4択） など） */
    sub?: string;
    /** 2段目に出すもの（練習の範囲など） */
    children?: Snippet;
  }
  let {
    onquit,
    quitLabel = "中断",
    current,
    total,
    done,
    sub = "",
    children,
  }: Props = $props();
  const ratio = $derived(
    total > 0 ? Math.min(1, Math.max(0, (done ?? current - 1) / total)) : 0,
  );
</script>

<div class="space-y-1">
  <div class="flex items-center gap-3">
    <button
      class="{btn.small} shrink-0 px-0"
      aria-label={quitLabel}
      title={quitLabel}
      onclick={onquit}><Icon name="close" /></button
    >
    <span
      class="shrink-0 text-lg font-bold whitespace-nowrap"
      data-testid="progress">{current} / {total}</span
    >
    <div
      class="h-2 min-w-8 flex-1 overflow-hidden rounded-full bg-stone-200 group-data-keyboard:hidden"
      aria-hidden="true"
    >
      <div
        class="h-full bg-stone-900 transition-[width] duration-300 ease-out-soft"
        style:width="{ratio * 100}%"
      ></div>
    </div>
    {#if sub}<span
        class="max-w-[45%] shrink-0 truncate text-sm text-stone-500 group-data-keyboard:hidden"
        data-testid="quiz-sub">{sub}</span
      >{/if}
  </div>
  {@render children?.()}
</div>
