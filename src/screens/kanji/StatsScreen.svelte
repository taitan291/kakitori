<script lang="ts">
  import StatCard from "../../components/StatCard.svelte";
  import TabBar from "../../components/TabBar.svelte";
  import ScreenHeader from "../../components/ScreenHeader.svelte";
  import TestBadge from "../../components/TestBadge.svelte";
  import { formatRate } from "../../domain/format";
  import { btn } from "../../components/buttons";
  import { shuffle } from "../../domain/random";
  import { launcher } from "../../state/launcher.svelte";
  import { history } from "../../state/kanji/history.svelte";
  import { questions } from "../../state/kanji/questions.svelte";
  import { router } from "../../state/router.svelte";
  import KanjiTable from "./KanjiTable.svelte";
  import WeakList from "./WeakList.svelte";

  const s = $derived(history.stats(questions.list, questions.scope));
  let tab = $state<"weak" | "kanji" | "round">("weak");

  /** 選んだ漢字だけで出題（仕様書 5.3） */
  async function startWith(ids: string[]) {
    if (!ids.length) return;
    await launcher.launch(shuffle(ids, Math.random), "normal");
  }
</script>

<div class="mx-auto max-w-4xl space-y-6 p-4 pb-16">
  <ScreenHeader title="統計" back="#/kanji">
    <TestBadge />
  </ScreenHeader>

  <section class="grid grid-cols-2 gap-3 md:grid-cols-4">
    <StatCard label="累計の解答" value={s.overall.total} testid="total" />
    <StatCard
      label="正答率"
      value={s.overall.total ? formatRate(s.overall.rate) : "—"}
      testid="rate"
    />
    <StatCard label="直近の出題" class="col-span-2">
      {#if s.overall.lastSession}
        <p class="text-2xl font-bold">
          {s.overall.lastSession.correct} / {s.overall.lastSession.total}
          <span class="text-sm font-normal text-stone-500">
            {new Date(s.overall.lastSession.answeredAt).toLocaleString("ja-JP")}
          </span>
        </p>
      {:else}
        <p class="text-stone-500">まだありません</p>
      {/if}
    </StatCard>
  </section>

  <TabBar
    tabs={[
      ["weak", "苦手な漢字"],
      ["kanji", "漢字ごと"],
      ["round", "回ごと"],
    ]}
    value={tab}
    onchange={(k) => (tab = k)}
  />

  {#if tab === "weak"}
    <WeakList items={s.weak} onstart={startWith} />
  {:else if tab === "kanji"}
    <KanjiTable items={s.byQuestion} />
  {:else}
    <table class="w-full rounded-2xl bg-white text-left">
      <thead class="text-sm text-stone-500">
        <tr
          ><th class="p-2">回</th><th class="p-2">解答数</th><th class="p-2"
            >正答</th
          ><th class="p-2">正答率</th></tr
        >
      </thead>
      <tbody>
        {#each s.byRound as r (r.round)}
          <tr class="border-t border-stone-100">
            <td class="p-2">第{r.round}回</td><td class="p-2">{r.total}</td><td
              class="p-2">{r.correct}</td
            >
            <td class="p-2">{formatRate(r.rate)}</td>
          </tr>
        {:else}
          <tr
            ><td class="p-2 text-stone-500" colspan="4">まだ記録がありません</td
            ></tr
          >
        {/each}
      </tbody>
    </table>
  {/if}

  <p class="text-sm text-stone-500">
    <button class="{btn.small} text-sm" onclick={() => router.go("review")}
      >復習する</button
    >
  </p>
</div>
