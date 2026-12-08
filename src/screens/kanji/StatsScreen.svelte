<script lang="ts">
  import StatsView from "../../components/stats/StatsView.svelte";
  import TestBadge from "./TestBadge.svelte";
  import { DEFAULT_CONFIG } from "../../domain/config";
  import {
    kanjiItems,
    kanjiSections,
    matchesKanji,
    weakKanji,
    type KanjiItem,
  } from "../../domain/kanji/stats";
  import { nightsOf, progressOf, triedIds } from "../../domain/progress";
  import { shuffle } from "../../domain/random";
  import { history } from "../../state/kanji/history.svelte";
  import { practicePlan } from "../../state/kanji/practice-plan.svelte";
  import { questions } from "../../state/kanji/questions.svelte";
  import { launcher } from "../../state/launcher.svelte";
  import { router } from "../../state/router.svelte";

  /** 漢字の統計（仕様書 5.3）。範囲はホームで選んだテスト */
  const s = $derived(history.stats(questions.list, questions.scope));
  const ids = $derived(questions.list.map((q) => q.id));
  const idSet = $derived(new Set(ids));
  const tried = $derived(triedIds(history.attempts));
  const progress = $derived(progressOf(ids, tried, history.review));
  const items = $derived(
    kanjiItems(questions.list, s.byQuestion, history.review),
  );
  const weak = $derived(weakKanji(items, DEFAULT_CONFIG.weakMinAttempts));
  const nights = $derived(
    nightsOf(history.attempts, DEFAULT_CONFIG.graduateStreak, idSet),
  );
  const sections = $derived(
    kanjiSections(questions.list, questions.tests, tried, history.review),
  );

  /** 選んだ漢字だけで出題（仕様書 5.3） */
  async function start(list: string[]) {
    await launcher.launch(shuffle(list, Math.random), "normal");
  }

  /** 練習してから、その漢字で出題する */
  async function practice(list: string[]) {
    if (!list.length) return;
    await launcher.beforeNewQuiz(() => {
      practicePlan.set({
        kind: "weak",
        questionIds: list,
        retry: { questionIds: shuffle(list, Math.random), mode: "normal" },
      });
      router.go("practice");
    });
  }
</script>

<StatsView
  title="統計"
  back="#/kanji"
  unit="問"
  noun="漢字"
  groupNoun="回"
  startVerb="出題"
  {progress}
  answered={s.overall}
  {nights}
  {sections}
  {items}
  {weak}
  matches={matchesKanji}
  placeholder="漢字・読みで探す"
  onstart={start}
  onreview={() => router.go("review")}
  onpractice={practice}
>
  {#snippet badge()}<TestBadge />{/snippet}
  {#snippet label(item: KanjiItem)}
    <span class="flex items-baseline gap-2">
      <span class="font-serif text-xl font-bold">{item.question.kanji}</span>
      <span class="text-xs text-stone-500">{item.id}</span>
    </span>
  {/snippet}
</StatsView>
