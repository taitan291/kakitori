<script lang="ts">
  import FuruText from "./FuruText.svelte";
  import GradingLayout from "../../components/layout/GradingLayout.svelte";
  import InkView from "../../handwriting/InkView.svelte";
  import type { Op } from "../../handwriting/strokes";
  import type { Question } from "../../domain/types";
  import { MediaQuery } from "svelte/reactivity";

  /** 1問の採点（仕様書 4.1）: 左に意味、中央に正しい漢字（上）と手書き（下）、右に本文。意味・本文・正しい漢字は縦書き */
  let { question, ops }: { question: Question; ops: Op[] } = $props();

  let box = $state({ w: 0, h: 0 });
  // スマホ縦向きは、正しい漢字と手書きが下の段に横並びになる（GradingLayout）。
  // 横幅を全部使えるので、3列のときより手書きを大きく出す。
  // 上の段（意味・本文）は残りの高さなので、手書きを大きくすると短くなる（2026-12-08 ユーザー要望「使いにくい」）
  const phonePortrait = new MediaQuery(
    "(width < 48rem) and (orientation: portrait)",
  );
  // 手書きの表示の大きさ: 画面の幅・高さに合わせる
  const inkSize = $derived(
    phonePortrait.current
      ? Math.max(96, Math.min(box.w * 0.58, box.h * 0.42, 360))
      : Math.max(96, Math.min(box.w * 0.34, box.h * 0.42, 360)),
  );
</script>

<div
  class="flex min-h-0 flex-1"
  bind:clientWidth={box.w}
  bind:clientHeight={box.h}
>
  <GradingLayout>
    {#snippet meaning()}
      <div class="flex h-full flex-col gap-1 rounded-2xl bg-white p-3">
        <p class="text-xs text-stone-500">意味</p>
        <p
          class="tategaki min-h-0 flex-1 text-base leading-relaxed md:text-lg"
          data-testid="meaning"
        >
          {question.imi}
        </p>
      </div>
    {/snippet}
    {#snippet answer()}
      <div class="flex flex-col items-center">
        <p class="text-xs text-stone-500">正しい漢字</p>
        <p
          class="flex items-center justify-center font-serif leading-none font-bold"
          style:min-width="{inkSize * 0.5}px"
          style:min-height="{inkSize * 0.5}px"
          style:font-size="{Math.min(
            (inkSize * 0.8) / Math.max(question.kanji.length, 1),
            inkSize * 0.45,
          )}px"
          data-testid="correct-kanji"
        >
          {#key question.id}
            <span class="animate-pop-in [writing-mode:vertical-rl]"
              >{question.kanji}</span
            >
          {/key}
        </p>
      </div>
      <div class="flex flex-col items-center">
        <p class="text-xs text-stone-500">自分の手書き</p>
        <InkView {ops} size={inkSize} />
      </div>
    {/snippet}
    {#snippet text()}
      <div class="flex h-full flex-col gap-1 rounded-2xl bg-white p-3">
        <p class="text-xs text-stone-500">本文</p>
        <FuruText
          furu={question.furu}
          yomi={question.yomi}
          vertical
          class="min-h-0 flex-1 text-lg md:text-2xl"
        />
      </div>
    {/snippet}
  </GradingLayout>
</div>
