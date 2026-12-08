<script lang="ts">
  import { onMount } from "svelte";
  import { attachInput } from "./input";
  import { createLiveStroke, renderOps, setupCanvas } from "./renderer";
  import { englishGuideBackground } from "./guides";
  import { addOp, type Op, type Tool } from "./strokes";

  interface Props {
    ops: Op[];
    tool: Tool;
    width: number;
    penOnly: boolean;
    onchange: (ops: Op[]) => void;
    label?: string;
    /** 高さ ÷ 幅。1 は正方形（漢字）、英単語は横長 */
    aspect?: number;
    /** 背景の線（英語ノートの4本線） */
    guide?: "english" | null;
    /** 空いている場所の中での縦の置き場所。top は上に寄せる（英単語: 問題のすぐ下に置く） */
    align?: "center" | "top";
  }

  let {
    ops,
    tool,
    width,
    penOnly,
    onchange,
    label = "手書きの欄",
    aspect = 1,
    guide = null,
    align = "center",
  }: Props = $props();

  let container: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null = null;
  const live = createLiveStroke(() => ctx);
  let size = $state(0);

  // 空いている場所に収まる最大の大きさ（漢字は正方形。設計計画書 4.2）。size は幅
  onMount(() => {
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width: w, height: h } = entry.contentRect;
      size = Math.floor(Math.min(w, h / aspect));
    });
    ro.observe(container);
    const detach = attachInput(canvas, {
      getTool: () => tool,
      getWidth: () => width,
      getPenOnly: () => penOnly,
      onProgress: (op, from) => live.draw(op, from),
      onStrokeEnd: (op) => {
        live.reset();
        onchange(addOp(ops, op));
      },
    });
    return () => {
      ro.disconnect();
      detach();
    };
  });

  // 大きさ・操作の列が変わったら全部描き直す
  $effect(() => {
    if (size <= 0) return;
    ctx = setupCanvas(canvas, size, window.devicePixelRatio || 1, aspect);
    renderOps(ctx, ops);
  });
</script>

<div
  bind:this={container}
  class="flex h-full w-full justify-center {align === 'top'
    ? 'items-start'
    : 'items-center'}"
>
  <canvas
    bind:this={canvas}
    aria-label={label}
    class="touch-none rounded-xl border-2 border-stone-300 bg-white shadow-inner select-none"
    style:width="{size}px"
    style:height="{size * aspect}px"
    style:background-image={guide === "english"
      ? englishGuideBackground()
      : undefined}
    style:-webkit-user-select="none"
    style:-webkit-touch-callout="none"
  ></canvas>
</div>
