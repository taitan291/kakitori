<script lang="ts">
  import { SHEET_FONT, type SheetLayout } from "../../domain/vocab/sheet";
  import { ANSWER_COLOR, canvasMeasure, fitAnswer } from "./sheet-render";

  /**
   * 紙の小テストの紙面を SVG で出す（仕様書 13.4.1）。拡大してもぼやけない。
   * 座標は紙の幅を 1 とする割合なので、SVG では 1000 倍して使う（小さすぎる文字の大きさを避ける）
   */
  let {
    layout,
    answers,
  }: {
    layout: SheetLayout;
    /** 赤で書く答え（採点のとき） */
    answers?: readonly string[];
  } = $props();
  const K = 1000;
  const measure = canvasMeasure();
</script>

<svg
  viewBox="0 0 {K} {layout.height * K}"
  class="absolute inset-0 h-full w-full select-none"
  style:font-family={SHEET_FONT}
  aria-hidden="true"
>
  <rect width={K} height={layout.height * K} fill="#ffffff" />
  {#each layout.items as it, i (i)}
    {#if it.t === "text"}
      <text
        x={it.x * K}
        y={it.y * K}
        font-size={it.size * K}
        font-weight={it.bold ? 700 : 400}
        text-anchor={it.right ? "end" : "start"}
        text-decoration={it.underline ? "underline" : undefined}
        fill={it.gray ? "#57534e" : "#1c1917"}
        xml:space="preserve">{it.text}</text
      >
    {:else if it.t === "box"}
      <rect
        x={it.x * K}
        y={it.y * K}
        width={it.w * K}
        height={it.h * K}
        fill="none"
        stroke="#1c1917"
        stroke-width="1.2"
        stroke-dasharray={it.dotted ? "2 3" : undefined}
      />
    {:else}
      <line
        x1={it.x1 * K}
        y1={it.y1 * K}
        x2={it.x2 * K}
        y2={it.y2 * K}
        stroke={it.gray ? "#a8a29e" : "#1c1917"}
        stroke-width="1"
      />
    {/if}
  {/each}
  {#if answers}
    {#each layout.answers as r, i (i)}
      {#if answers[i]}
        {@const size = fitAnswer(answers[i]!, r, measure)}
        <text
          x={(r.x + r.w / 2) * K}
          y={(r.y + r.h / 2 + size * 0.36) * K}
          font-size={size * K}
          font-weight="700"
          text-anchor="middle"
          fill={ANSWER_COLOR}>{answers[i]}</text
        >
      {/if}
    {/each}
  {/if}
</svg>
