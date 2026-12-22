<script lang="ts">
  import { card } from "../buttons";
  import { formatRate } from "../../domain/format";
  import type { GroupRow, GroupSection } from "../../domain/progress";
  import ProgressBar from "./ProgressBar.svelte";

  /**
   * 小カテゴリ（漢字は第n回、英単語は小テスト）ごとの「覚えた」の帯と正答率。押すとその回で出題する。
   * 大カテゴリ（テスト）の見出しには、その全体の数を出す
   */
  interface Props {
    title: string;
    sections: readonly GroupSection[];
    /** 行を押したときの説明（例: 押すとその回で出題） */
    hint: string;
    onpick: (row: GroupRow) => void;
  }
  let { title, sections, hint, onpick }: Props = $props();
</script>

<section class="{card} space-y-2" data-testid="stats-groups">
  <h2 class="flex items-baseline justify-between font-bold">
    {title}<span class="text-xs font-normal text-stone-500">{hint}</span>
  </h2>
  {#each sections as s (s.key)}
    {#if s.title}
      <h3
        class="flex items-baseline justify-between gap-2 pt-1 text-sm font-bold text-stone-600"
        data-testid="group-section"
      >
        <span>{s.title}</span>
        <span class="shrink-0 text-xs font-normal"
          >{s.progress.known}/{s.progress.total} 覚えた・正答率 {s.answered
            .total
            ? formatRate(s.answered.rate)
            : "—"}</span
        >
      </h3>
    {/if}
    <ul>
      {#each s.rows as r (r.key)}
        <li>
          <button
            class="flex min-h-11 w-full items-center gap-3 rounded-lg px-1 text-left hover:bg-stone-50"
            onclick={() => onpick(r)}
            data-testid="group-row"
          >
            <span class="w-24 shrink-0 leading-tight sm:w-36"
              >{r.label}{#if r.sub}<span class="block text-xs text-stone-500"
                  >{r.sub}</span
                >{/if}</span
            >
            <span class="min-w-0 flex-1"
              ><ProgressBar progress={r.progress} thin /></span
            >
            <span
              class="w-14 shrink-0 text-right text-sm leading-tight text-stone-600"
              >{r.progress.known}/{r.progress.total}<span
                class="block text-xs text-stone-500"
                data-testid="group-rate"
                >{r.answered.total ? formatRate(r.answered.rate) : "—"}</span
              ></span
            >
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="text-stone-500">範囲に問題がありません</p>
  {/each}
</section>
