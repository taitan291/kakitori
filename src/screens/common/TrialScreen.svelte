<script lang="ts">
  import HandwritingCanvas from "../../handwriting/HandwritingCanvas.svelte";
  import type { Op } from "../../handwriting/strokes";
  import { InkEditor } from "../../state/ink-editor.svelte";
  import ToolBar from "../../components/ToolBar.svelte";
  import Icon from "../../components/Icon.svelte";
  import { settings } from "../../state/settings.svelte";
  import { backLink } from "../../components/buttons";

  /** 試し書き。設定のペンの太さと「ペン入力のみ」で書く（記録しない） */
  let ops = $state.raw<Op[]>([]);
  const ink = new InkEditor({ ops: () => ops, save: (next) => (ops = next) });
</script>

<div class="flex h-dvh flex-col gap-2 p-3">
  <div class="flex flex-wrap items-center gap-3">
    <a href="#/settings" class={backLink}
      ><Icon name="prev" class="size-5" />戻る</a
    >
    <h1 class="text-lg font-bold">試し書き</h1>
  </div>
  <ToolBar {ink} />
  <div class="min-h-0 flex-1">
    <HandwritingCanvas
      ops={ink.ops}
      tool={ink.tool}
      width={ink.width}
      penOnly={settings.value.penOnly}
      onchange={ink.write}
    />
  </div>
</div>
