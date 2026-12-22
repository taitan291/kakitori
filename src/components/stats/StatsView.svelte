<script lang="ts" generics="T extends StatItem">
  import type { Snippet } from "svelte";
  import ScreenHeader from "../ScreenHeader.svelte";
  import TabBar from "../TabBar.svelte";
  import { btn } from "../buttons";
  import type {
    GroupRow,
    GroupSection,
    Night,
    ProgressIds,
    StatItem,
  } from "../../domain/progress";
  import type { Tally } from "../../domain/tally";
  import GroupProgress from "./GroupProgress.svelte";
  import ItemBrowser from "./ItemBrowser.svelte";
  import NightChart from "./NightChart.svelte";
  import ProgressSummary from "./ProgressSummary.svelte";
  import ScopePicker from "./ScopePicker.svelte";
  import WeakPanel from "./WeakPanel.svelte";

  /**
   * 統計の画面（漢字・英単語で共通、2026-12-08〜）。タブは「まとめ／苦手／1つずつ」。
   * まとめ: 範囲の要約（覚えた／復習中／まだ）・夜ごと・回ごと・苦手の上位。どこからでも出題できる
   * 範囲は上で選ぶ大カテゴリ（漢字はテスト、英単語は定期テスト。2026-12-21〜）
   */
  interface Props {
    title: string;
    back: string;
    /** 題の横に出す範囲の印（大カテゴリを選べないとき） */
    badge?: Snippet;
    /** 大カテゴリの選択肢（[値, 名前]）。空なら選ばない */
    scopes?: readonly (readonly [string, string])[];
    scope?: string;
    onscope?: (value: string) => void;
    /** 数え方（問・語） */
    unit: string;
    /** 何と呼ぶか（漢字・単語） */
    noun: string;
    /** 小カテゴリの呼び名（回・小テスト・区切り） */
    groupNoun: string;
    /** 出題のボタンの言葉（出題・小テスト） */
    startVerb: string;
    progress: ProgressIds;
    answered: Tally;
    nights: readonly Night[];
    sections: readonly GroupSection[];
    /** 範囲のすべて（問題の順） */
    items: readonly T[];
    /** 苦手（並べ済み） */
    weak: readonly T[];
    label: Snippet<[T]>;
    matches: (item: T, query: string) => boolean;
    placeholder: string;
    onstart: (ids: string[]) => void;
    onreview: () => void;
    onpractice: (ids: string[]) => void;
    /** まとめの最後に出すもの（英単語のモードごと） */
    extra?: Snippet;
  }
  let {
    title,
    back,
    badge,
    scopes = [],
    scope = "",
    onscope = () => {},
    unit,
    noun,
    groupNoun,
    startVerb,
    progress,
    answered,
    nights,
    sections,
    items,
    weak,
    label,
    matches,
    placeholder,
    onstart,
    onreview,
    onpractice,
    extra,
  }: Props = $props();

  let tab = $state<"summary" | "weak" | "items">("summary");
  const pick = (row: GroupRow) => onstart(row.ids);
</script>

<div class="mx-auto max-w-4xl space-y-4 p-4 pb-16">
  <ScreenHeader {title} {back}>
    {#if badge && !scopes.length}{@render badge()}{/if}
  </ScreenHeader>

  {#if scopes.length}
    <ScopePicker options={scopes} value={scope} onchange={onscope} />
  {/if}

  <TabBar
    tabs={[
      ["summary", "まとめ"],
      ["weak", "苦手"],
      ["items", "1つずつ"],
    ]}
    value={tab}
    onchange={(k) => (tab = k)}
  />

  {#key tab}
    <div class="animate-rise space-y-4">
      {#if tab === "summary"}
        <div class="grid gap-4 md:grid-cols-2 md:items-start">
          <div class="space-y-4">
            <ProgressSummary {progress} {unit} {answered}>
              {#snippet actions()}
                {#if progress.fresh}
                  <button
                    class={btn.primary}
                    onclick={() => onstart(progress.ids.fresh)}
                    >まだの {progress.fresh}{unit}で{startVerb}</button
                  >
                {/if}
                {#if progress.review}
                  <button
                    class={progress.fresh ? btn.secondary : btn.primary}
                    onclick={onreview}
                    >復習中の {progress.review}{unit}を復習</button
                  >
                {/if}
              {/snippet}
            </ProgressSummary>
            <NightChart {nights} {unit} />
          </div>
          <div class="space-y-4">
            <GroupProgress
              title="{groupNoun}ごと"
              {sections}
              hint="押すと{startVerb}"
              onpick={pick}
            />
            <WeakPanel
              items={weak}
              {label}
              {noun}
              limit={5}
              {startVerb}
              {onstart}
              {onpractice}
              onmore={() => (tab = "weak")}
            />
          </div>
        </div>
        {#if extra}{@render extra()}{/if}
      {:else if tab === "weak"}
        <WeakPanel
          items={weak}
          {label}
          {noun}
          {startVerb}
          {onstart}
          {onpractice}
        />
      {:else}
        <ItemBrowser
          {items}
          {label}
          {sections}
          {groupNoun}
          {matches}
          {placeholder}
        />
      {/if}
    </div>
  {/key}
</div>
