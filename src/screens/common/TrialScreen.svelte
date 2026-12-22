<script lang="ts">
  import HandwritingCanvas from "../../handwriting/HandwritingCanvas.svelte";
  import {
    ERASER_WIDTH,
    PEN_WIDTHS,
    canUndo,
    clearAll,
    redoStep,
    undoStep,
    type InkHistory,
    type Op,
    type Tool,
  } from "../../handwriting/strokes";
  import ToolBar from "../../components/ToolBar.svelte";
  import Icon from "../../components/Icon.svelte";
  import { settings } from "../../state/settings.svelte";
  import { backLink } from "../../components/buttons";

  /** 試し書き。設定のペンの太さと「ペン入力のみ」で書く（記録しない） */
  let ops = $state.raw<Op[]>([]);
  let redo = $state.raw<Op[]>([]);
  const apply = (h: InkHistory) => ({ ops, redo } = h);
  let tool = $state<Tool>("pen");
</script>

<div class="flex h-dvh flex-col gap-2 p-3">
  <div class="flex flex-wrap items-center gap-3">
    <a href="#/settings" class={backLink}
      ><Icon name="prev" class="size-5" />戻る</a
    >
    <h1 class="text-lg font-bold">試し書き</h1>
  </div>
  <ToolBar
    {tool}
    canUndo={canUndo(ops)}
    canRedo={redo.length > 0}
    onTool={(t) => (tool = t)}
    onUndo={() => apply(undoStep(ops, redo))}
    onRedo={() => apply(redoStep(ops, redo))}
    onClear={() => apply({ ops: clearAll(ops), redo: [] })}
  />
  <div class="min-h-0 flex-1">
    <HandwritingCanvas
      {ops}
      {tool}
      width={tool === "pen"
        ? PEN_WIDTHS[settings.value.penWidth]
        : ERASER_WIDTH}
      penOnly={settings.value.penOnly}
      onchange={(o) => apply({ ops: o, redo: [] })}
    />
  </div>
</div>
