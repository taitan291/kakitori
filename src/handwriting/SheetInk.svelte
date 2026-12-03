<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { attachInput, type Gestures } from "./input";
  import { createLiveStroke, renderOps, setupCanvas } from "./renderer";
  import { addOp, type Op, type Tool } from "./strokes";

  /**
   * 紙面の上に重ねる手書きの層（仕様書 13.4.1）。座標は紙の幅を 1 とする割合。
   * 拡大しても canvas の画素数が多くなりすぎないように、画素密度を抑える（iPad の上限を超えないように）。
   * 大きさが変わっている間（拡大・縮小のバーを動かしている間）は、今の絵を引き伸ばして見せ、
   * 止まってから新しい大きさで描き直す（座標は割合なので、描き直す前に書いても位置はずれない）。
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
  /** 描き直しを待っている大きさの変更 */
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;

  function setup() {
    clearTimeout(resizeTimer);
    resizeTimer = undefined;
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.min(dpr, Math.sqrt(MAX_PIXELS / (size * size * aspect)));
    ctx = setupCanvas(canvas, size, scale, aspect);
    renderOps(ctx, ops);
  }
  /** 書き始める前に、待っている描き直しを済ませる（書いている線が消えないように） */
  function flush() {
    if (resizeTimer !== undefined) setup();
  }

  onMount(() => {
    canvas.addEventListener("pointerdown", flush, { capture: true });
    const detach = attachInput(canvas, {
      getTool: () => tool,
      getWidth: () => width,
      getPenOnly: () => penOnly,
      maxY: aspect,
      gestures: {
        getPanMode: () => gestures.getPanMode(),
        onPan: (dx, dy) => gestures.onPan(dx, dy),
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
    });
    return () => {
      clearTimeout(resizeTimer);
      canvas.removeEventListener("pointerdown", flush, { capture: true });
      detach();
    };
  });

  // 大きさ: 最初はすぐ、変わったら止まって 0.12 秒後に描き直す
  $effect(() => {
    if (size <= 0) return;
    if (!ctx) {
      untrack(setup);
      return;
    }
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(setup, 120);
  });

  // 線が増えた・消えた
  $effect(() => {
    const o = ops;
    if (ctx) renderOps(ctx, o);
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
