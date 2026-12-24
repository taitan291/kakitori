<script lang="ts">
  import CountPicker from "../../components/CountPicker.svelte";
  import Dialog from "../../components/Dialog.svelte";
  import { btn } from "../../components/buttons";
  import StatsView from "../../components/stats/StatsView.svelte";
  import { DEFAULT_CONFIG } from "../../domain/config";
  import {
    kanjiItems,
    kanjiSections,
    matchesKanji,
    questionsInTest,
    weakKanji,
    type KanjiItem,
  } from "../../domain/kanji/stats";
  import {
    latestTestId,
    nightsOf,
    progressOf,
    tallyMap,
    triedIds,
  } from "../../domain/progress";
  import { pickRandom, pickReview, resolveCount } from "../../domain/picker";
  import { shuffle } from "../../domain/random";
  import { testLabel } from "../../domain/tests";
  import type { Mode } from "../../domain/types";
  import { history } from "../../state/kanji/history.svelte";
  import { practicePlan } from "../../state/kanji/practice-plan.svelte";
  import { questions } from "../../state/kanji/questions.svelte";
  import { launcher } from "../../state/launcher.svelte";
  import { router } from "../../state/router.svelte";
  import { settings } from "../../state/settings.svelte";
  import { ALL_TESTS, statsScope } from "../../state/stats-scope.svelte";

  /**
   * 漢字の統計（仕様書 5.3）。大カテゴリはテスト（小テストの範囲）、小カテゴリは第n回（2026-12-21〜）。
   * 初めは最後に解いた問題のテスト
   */
  const scopes = $derived(
    questions.tests.length
      ? [
          ...questions.tests.map((t) => [t.id, testLabel(t)] as const),
          [ALL_TESTS, "すべて"] as const,
        ]
      : [],
  );
  const scope = $derived.by(() => {
    const chosen = statsScope.kanji;
    if (chosen && scopes.some(([k]) => k === chosen)) return chosen;
    return (
      latestTestId(
        questions.tests,
        history.attempts,
        (t) => new Set(questionsInTest(questions.all, t).map((q) => q.id)),
      ) ?? ALL_TESTS
    );
  });
  const test = $derived(questions.tests.find((t) => t.id === scope) ?? null);
  const list = $derived(questionsInTest(questions.all, test));
  const idSet = $derived(new Set(list.map((q) => q.id)));
  const s = $derived(history.stats(list, test ? idSet : null));
  const tried = $derived(triedIds(history.attempts));
  const progress = $derived(
    progressOf(
      list.map((q) => q.id),
      tried,
      history.review,
    ),
  );
  const items = $derived(kanjiItems(list, s.byQuestion, history.review));
  const weak = $derived(weakKanji(items, DEFAULT_CONFIG.weakMinAttempts));
  const nights = $derived(
    nightsOf(history.attempts, DEFAULT_CONFIG.graduateStreak, idSet),
  );
  const sections = $derived(
    kanjiSections(
      list,
      questions.tests,
      tried,
      history.review,
      tallyMap(history.attempts),
    ),
  );

  /** これより多いときは、始める前に問題数を聞く */
  const ASK_OVER = 10;
  /** 問題数を選んでいる出題（null なら窓を出さない） */
  let asking = $state.raw<{ ids: string[]; mode: Mode } | null>(null);
  let wanted = $state(settings.value.lastCount);
  const count = $derived(resolveCount(wanted, asking?.ids.length ?? 0));

  /** 選んだ漢字だけで出題（仕様書 5.3） */
  async function start(ids: string[], mode: Mode = "normal") {
    if (ids.length > ASK_OVER) asking = { ids, mode };
    else await launcher.launch(shuffle(ids, Math.random), mode);
  }

  async function startAsked() {
    if (!asking) return;
    const { ids, mode } = asking;
    const picked =
      mode === "review"
        ? pickReview(
            ids.flatMap((id) => history.review.get(id) ?? []),
            count,
            Math.random,
          )
        : pickRandom(ids, count, Math.random);
    asking = null;
    await launcher.launch(picked, mode);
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
  {scopes}
  {scope}
  onscope={(k) => (statsScope.kanji = k)}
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
  onreview={() => start(progress.ids.review, "review")}
  onpractice={practice}
>
  {#snippet label(item: KanjiItem)}
    <span class="flex items-baseline gap-2">
      <span class="font-serif text-xl font-bold">{item.question.kanji}</span>
      <span class="text-xs text-stone-500">{item.id}</span>
    </span>
  {/snippet}
</StatsView>

<Dialog
  open={asking !== null}
  title="何問出しますか？"
  onclose={() => (asking = null)}
>
  <CountPicker
    value={wanted}
    max={asking?.ids.length ?? 0}
    onchange={(n) => (wanted = n)}
  />
  {#snippet actions()}
    <button class={btn.secondary} onclick={() => (asking = null)}>やめる</button
    >
    <button class={btn.primary} onclick={startAsked}>{count} 問で始める</button>
  {/snippet}
</Dialog>
