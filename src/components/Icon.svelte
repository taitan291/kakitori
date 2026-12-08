<script lang="ts" module>
  // Material Symbols（Rounded, weight 400）の SVG を同梱して使う。外部への通信なしでオフラインでも出る。
  // ビルドのときに SVGO で小さくし、fill="currentColor" と aria-hidden を付けている（scripts/vite-assets.ts）
  import stylus from "@material-symbols/svg-400/rounded/stylus.svg?raw";
  import inkEraser from "@material-symbols/svg-400/rounded/ink_eraser.svg?raw";
  import undo from "@material-symbols/svg-400/rounded/undo.svg?raw";
  import redo from "@material-symbols/svg-400/rounded/redo.svg?raw";
  import deleteSweep from "@material-symbols/svg-400/rounded/delete_sweep.svg?raw";
  import panTool from "@material-symbols/svg-400/rounded/pan_tool.svg?raw";
  import zoomIn from "@material-symbols/svg-400/rounded/zoom_in.svg?raw";
  import zoomOut from "@material-symbols/svg-400/rounded/zoom_out.svg?raw";
  import fitWidth from "@material-symbols/svg-400/rounded/fit_width.svg?raw";
  import pdf from "@material-symbols/svg-400/rounded/picture_as_pdf.svg?raw";
  import cards from "@material-symbols/svg-400/rounded/style.svg?raw";
  import translate from "@material-symbols/svg-400/rounded/translate.svg?raw";
  import paper from "@material-symbols/svg-400/rounded/description.svg?raw";
  import volumeUp from "@material-symbols/svg-400/rounded/volume_up.svg?raw";
  import close from "@material-symbols/svg-400/rounded/close.svg?raw";
  import chevronLeft from "@material-symbols/svg-400/rounded/chevron_left.svg?raw";
  import chevronRight from "@material-symbols/svg-400/rounded/chevron_right.svg?raw";
  import questionMark from "@material-symbols/svg-400/rounded/question_mark.svg?raw";
  import gear from "@material-symbols/svg-400/rounded/settings.svg?raw";

  const icons = {
    pen: stylus,
    eraser: inkEraser,
    undo,
    redo,
    clear: deleteSweep,
    hand: panTool,
    zoomIn,
    zoomOut,
    fitWidth,
    pdf,
    cards,
    translate,
    paper,
    speak: volumeUp,
    close,
    prev: chevronLeft,
    next: chevronRight,
    dontKnow: questionMark,
    settings: gear,
  } as const;
  export type IconName = keyof typeof icons;
</script>

<script lang="ts">
  let { name, class: cls = "size-6" }: { name: IconName; class?: string } =
    $props();
  // 大きさは class で決め、色は文字色に合わせる
  const svg = $derived(icons[name]);
</script>

<span class="inline-flex shrink-0 {cls} [&>svg]:size-full">
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- 同梱の固定の SVG だけを入れる -->
  {@html svg}
</span>
