<script lang="ts">
  import { onMount } from "svelte";
  import { attachInput, type Gestures } from "./input";
  import { createLiveStroke, renderOps, setupCanvas } from "./renderer";
  import { addOp, type Op, type Tool } from "./strokes";

  /**
   * 紙面の上に重ねる手書きの層（仕様書 13.4.1）。座標は紙の幅を 1 とする割合。
   * 拡大しても canvas の画素数が多くなりすぎないように、画素密度を抑える（iPad の上限を超えないように）。
   */
  interface Props {
    ops: Op[];
    tool: Tool;
    width: number;
    penOnly: boolean;
    /** 表示の幅（CSS px） */
    size: number;
    /** 高さ ÷ 幅 */
    aspect: number;
    gestures: Gestures;
    onchange: (ops: Op[]) => void;
  }
  let { ops, tool, width, penOnly, size, aspect, gestures, onchange }: Props =
    $props();

  const MAX_PIXELS = 12_000_000;
  let canvas: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null = null;
  const live = createLiveStroke(() => ctx);

  onMount(() =>
    attachInput(canvas, {
      getTool: () => tool,
      getWidth: () => width,
      getPenOnly: () => penOnly,
      maxY: aspect,
      gestures: {
        getPanMode: () => gestures.getPanMode(),
        onPan: (dx, dy) => gestures.onPan(dx, dy),
        onPinchStart: (x, y) => gestures.onPinchStart(x, y),
        onPinch: (r, x, y) => gestures.onPinch(r, x, y),
        onPinchEnd: () => gestures.onPinchEnd(),
        onCancel: () => {
          live.reset();
          if (ctx) renderOps(ctx, ops);
          gestures.onCancel();
        },
      },
      onProgress: (op, from) => live.draw(op, from),
      onStrokeEnd: (op) => {
        live.reset();
        onchange(addOp(ops, op));
      },
    }),
  );

  $effect(() => {
    if (size <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.min(dpr, Math.sqrt(MAX_PIXELS / (size * size * aspect)));
    ctx = setupCanvas(canvas, size, scale, aspect);
    renderOps(ctx, ops);
  });
</script>

<canvas
  bind:this={canvas}
  aria-label="紙面の手書き"
  class="absolute inset-0 touch-none select-none"
  style:width="{size}px"
  style:height="{size * aspect}px"
  style:-webkit-user-select="none"
  style:-webkit-touch-callout="none"
></canvas>
