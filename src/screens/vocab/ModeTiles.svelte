<script lang="ts">
  import Icon from "../../components/Icon.svelte";
  import {
    MODE_INFO,
    PRACTICE_MODES,
    QUIZ_MODES,
    TEST_MODES,
    WRITE_MODES,
    type AnswerHow,
    type VocabMode,
  } from "../../domain/vocab/modes";
  import { EXAM_LAYOUT, EXAM_SIZE } from "../../domain/vocab/paper";

  /** 英単語のホームのモードのボタン（仕様書 13.3）: 小テスト・テスト（4択）・テスト（書く）・練習 */
  let {
    disabled,
    onstart,
  }: { disabled: boolean; onstart: (mode: VocabMode) => void } = $props();

  /** 答え方の札の色 */
  const HOW_STYLE: Record<AnswerHow, string> = {
    "4択": "bg-sky-100 text-sky-900",
    書く: "bg-amber-100 text-amber-900",
    覚える: "bg-emerald-100 text-emerald-900",
    紙面: "bg-stone-200 text-stone-900",
    打つ: "bg-stone-200 text-stone-900",
  };
</script>

<!-- モードのボタン: 記号（A・B・C かアイコン）・形・答え方の札を分けて大きく出す（2026-12-03 ユーザー要望「ひと目でわかるように」） -->
{#snippet modeMark(m: VocabMode, cls: string)}
  {@const info = MODE_INFO[m]}
  <span
    aria-hidden="true"
    class="flex shrink-0 items-center justify-center rounded-full font-black {cls}"
  >
    {#if info.mark}{info.mark}{:else}<Icon
        name={m === "flash" ? "cards" : m === "exam" ? "paper" : "translate"}
        class="size-[60%]"
      />{/if}
  </span>
{/snippet}

{#snippet howChip(m: VocabMode)}
  {@const how = MODE_INFO[m].how}
  <span
    data-testid="mode-how"
    class="rounded-full px-2.5 py-0.5 text-sm font-bold {HOW_STYLE[how]}"
    >{how}</span
  >
{/snippet}

{#snippet modeTile(m: VocabMode)}
  {@const info = MODE_INFO[m]}
  <button
    class="flex min-h-32 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-stone-300 bg-white p-2 text-center disabled:opacity-40"
    {disabled}
    aria-label="{info.title}。{info.description}"
    title={info.description}
    data-testid="mode-tile"
    onclick={() => onstart(m)}
  >
    {@render modeMark(m, "size-10 bg-stone-900 text-xl text-white")}
    <span class="text-base leading-tight font-bold sm:text-lg"
      >{info.label}</span
    >
    {@render howChip(m)}
  </button>
{/snippet}

<section class="space-y-2" aria-labelledby="vocab-quiz-heading">
  <h2 id="vocab-quiz-heading" class="sr-only">小テスト</h2>
  {#each QUIZ_MODES as m (m)}
    {@const info = MODE_INFO[m]}
    <button
      class="flex w-full items-center gap-4 rounded-2xl border-2 border-stone-900 bg-stone-900 p-4 text-left text-white disabled:opacity-40"
      {disabled}
      aria-label="{info.title}。{info.description}"
      title={info.description}
      data-testid="mode-tile"
      onclick={() => onstart(m)}
    >
      {@render modeMark(m, "size-12 bg-white text-stone-900")}
      <span class="min-w-0 flex-1">
        <span class="block text-xl font-bold">{info.label}</span>
        <span class="block text-sm text-stone-300"
          >{EXAM_SIZE} 問（A {EXAM_LAYOUT.tchoose}・B {EXAM_LAYOUT.tfill}・C
          {EXAM_LAYOUT.tmean}）</span
        >
      </span>
      <span
        class="rounded-full bg-white px-2.5 py-0.5 text-sm font-bold text-stone-900"
        >{info.how}</span
      >
    </button>
  {/each}
</section>

<section class="space-y-2" aria-labelledby="vocab-test-heading">
  <h2 id="vocab-test-heading" class="text-lg font-bold">テスト（4択）</h2>
  <div class="grid grid-cols-3 gap-2">
    {#each TEST_MODES as m (m)}
      {@render modeTile(m)}
    {/each}
  </div>
</section>

<section class="space-y-2" aria-labelledby="vocab-write-heading">
  <h2 id="vocab-write-heading" class="text-lg font-bold">テスト（書く）</h2>
  <div class="grid grid-cols-3 gap-2">
    {#each WRITE_MODES as m (m)}
      {@render modeTile(m)}
    {/each}
  </div>
</section>

<section class="space-y-2" aria-labelledby="vocab-practice-heading">
  <h2 id="vocab-practice-heading" class="text-lg font-bold">練習</h2>
  <div class="grid grid-cols-3 gap-2">
    {#each PRACTICE_MODES as m (m)}
      {@render modeTile(m)}
    {/each}
  </div>
</section>

<ul class="text-sm text-stone-500" data-testid="mode-legend">
  <li>A 空欄: 英文の空欄に入る語</li>
  <li>B 和訳: 和訳を見て、英文の空欄に入る語</li>
  <li>C 意味: 太字の語の意味</li>
</ul>
