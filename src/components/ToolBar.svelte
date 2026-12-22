<script lang="ts">
  import Icon, { type IconName } from "./Icon.svelte";
  import { canUndo, type Tool } from "../handwriting/strokes";
  import type { InkEditor } from "../state/ink-editor.svelte";

  interface Props {
    ink: InkEditor;
    /** 紙面を動かす「移動」の道具（紙の小テストだけ。仕様書 13.4.1） */
    hand?: { on: boolean; toggle: () => void };
  }
  let { ink, hand }: Props = $props();
  const handOn = $derived(hand?.on ?? false);
  /** 使っている道具（「移動」のときはどちらでもない） */
  const tool = $derived(handOn ? null : ink.tool);

  function choose(t: Tool) {
    ink.tool = t;
    if (hand?.on) hand.toggle();
  }

  const base =
    "inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-lg border px-3 text-base font-medium select-none disabled:opacity-40 @max-md:min-w-14 @max-md:flex-col @max-md:gap-0 @max-md:px-1.5 @max-md:py-1 @max-md:text-[11px] @max-md:leading-tight";
  const on = "border-stone-900 bg-stone-900 text-white";
  const off = "border-stone-300 bg-white text-stone-800";
</script>

{#snippet item(icon: IconName, label: string)}
  <Icon name={icon} class="size-6" />
  <span aria-hidden="true">{label}</span>
{/snippet}

<!-- 名前はどの幅でも同じ短い名前（2026-12-08 ユーザー要望「統一感」）。置き場所の幅が狭いとき（スマホ、横向きの右の列）はアイコンの下に出す -->
<div class="@container">
  <div
    class="flex flex-wrap gap-2 @max-md:gap-1.5"
    role="toolbar"
    aria-label="道具"
  >
    <button
      class="{base} {tool === 'pen' ? on : off}"
      aria-pressed={tool === "pen"}
      aria-label="ペン"
      onclick={() => choose("pen")}
    >
      {@render item("pen", "ペン")}
    </button>
    <button
      class="{base} {tool === 'eraser' ? on : off}"
      aria-pressed={tool === "eraser"}
      aria-label="消しゴム"
      onclick={() => choose("eraser")}
    >
      {@render item("eraser", "消す")}
    </button>
    {#if hand}
      <button
        class="{base} {hand.on ? on : off}"
        aria-pressed={hand.on}
        aria-label="移動"
        title="紙面を動かす（2本指でも動かせる）"
        onclick={hand.toggle}
      >
        {@render item("hand", "移動")}
      </button>
    {/if}
    <button
      class="{base} {off}"
      disabled={!canUndo(ink.ops)}
      aria-label="1つ戻す"
      title="1つ戻す（Ctrl/⌘+Z）"
      onclick={ink.undo}
    >
      {@render item("undo", "戻す")}
    </button>
    <button
      class="{base} {off}"
      disabled={ink.redos.length === 0}
      aria-label="やり直す"
      title="やり直す（Ctrl/⌘+Shift+Z）"
      onclick={ink.redo}
    >
      {@render item("redo", "やり直す")}
    </button>
    <button class="{base} {off}" aria-label="全部消す" onclick={ink.clear}>
      {@render item("clear", "全消去")}
    </button>
  </div>
</div>
