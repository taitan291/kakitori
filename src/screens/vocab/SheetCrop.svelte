<script lang="ts">
  import type { SheetLayout, SheetRect } from "../../domain/vocab/sheet";
  import InkView from "../../handwriting/InkView.svelte";
  import { cropOps } from "../../handwriting/crop";
  import type { Op } from "../../handwriting/strokes";
  import SheetPaper from "./SheetPaper.svelte";

  /**
   * 紙面の一部（ある問題の答えの場所）を、紙面と手書きを重ねて出す（仕様書 13.4.1。採点画面）。
   * 紙面は SVG を大きくして位置をずらし、手書きはその場所だけを切り出して描く。
   */
  let {
    layout,
    rect,
    ops,
    width,
    answers,
  }: {
    layout: SheetLayout;
    rect: SheetRect;
    ops: readonly Op[];
    /** 表示の幅（CSS px） */
    width: number;
    answers?: readonly string[];
  } = $props();
  const scale = $derived(width / rect.w);
  const cropped = $derived(cropOps(ops, rect));
</script>

<div
  class="relative overflow-hidden rounded-xl border-2 border-stone-300 bg-white"
  style:width="{width}px"
  style:height="{width * (rect.h / rect.w)}px"
  role="img"
  aria-label="自分の手書き（紙面）"
  data-testid="sheet-crop"
>
  <div
    class="absolute"
    style:left="{-rect.x * scale}px"
    style:top="{-rect.y * scale}px"
    style:width="{scale}px"
    style:height="{scale * layout.height}px"
  >
    <SheetPaper {layout} {answers} />
  </div>
  <div class="absolute inset-0">
    <InkView ops={cropped} size={width} aspect={rect.h / rect.w} plain />
  </div>
</div>
