<script lang="ts">
  import { englishGuideBackground } from "./guides";
  import { renderOps, setupCanvas } from "./renderer";
  import type { Op } from "./strokes";

  /** 手書きを表示だけする（採点画面など） */
  let {
    ops,
    size,
    label = "自分の手書き",
    aspect = 1,
    guide = null,
    plain = false,
  }: {
    ops: Op[];
    /** 幅（CSS px） */
    size: number;
    label?: string;
    /** 高さ ÷ 幅 */
    aspect?: number;
    guide?: "english" | null;
    /** 枠と白い背景なし（紙面の上に重ねるとき） */
    plain?: boolean;
  } = $props();
  let canvas: HTMLCanvasElement;

  $effect(() => {
    if (size <= 0) return;
    renderOps(
      setupCanvas(canvas, size, window.devicePixelRatio || 1, aspect),
      ops,
    );
  });
</script>

<div role="img" aria-label={label} class="inline-block leading-none">
  <canvas
    bind:this={canvas}
    class={plain ? "" : "rounded-xl border-2 border-stone-300 bg-white"}
    style:width="{size}px"
    style:height="{size * aspect}px"
    style:background-image={guide === "english"
      ? englishGuideBackground()
      : undefined}
  ></canvas>
</div>
