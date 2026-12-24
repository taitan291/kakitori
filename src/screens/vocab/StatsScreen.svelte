<script lang="ts">
  import StatsView from "../../components/stats/StatsView.svelte";
  import { card } from "../../components/buttons";
  import { DEFAULT_CONFIG } from "../../domain/config";
  import { formatRate } from "../../domain/format";
  import {
    latestTestId,
    nightsOf,
    progressOf,
    tallyMap,
    triedIds,
  } from "../../domain/progress";
  import { shuffle } from "../../domain/random";
  import { tally } from "../../domain/tally";
  import { MODE_INFO } from "../../domain/vocab/modes";
  import { buildPaper, EXAM_SIZE } from "../../domain/vocab/paper";
  import { blankInfo, type Word } from "../../domain/vocab/words";
  import { cocetTestWords, testLabel } from "../../domain/tests";
  import {
    matchesWord,
    statsByMode,
    statsByWord,
    vocabItems,
    vocabSections,
    weakVocab,
    wordsInScope,
    type VocabItem,
  } from "../../domain/vocab/stats";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabStudy } from "../../state/vocab/study.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { router } from "../../state/router.svelte";
  import { ALL_TESTS, statsScope } from "../../state/stats-scope.svelte";
  import Meaning from "./Meaning.svelte";
  import { launchPaper } from "./start";

  /**
   * 英単語の統計（仕様書 13.6）。漢字の統計と同じ形。大カテゴリは定期テスト、小カテゴリは小テスト
   * （2026-12-21〜）。初めは最後に解いた単語のテスト。テストがなければホームで選んだ範囲
   */
  const tests = $derived(vocabWords.tests);
  const tried = $derived(triedIds(vocabHistory.attempts));
  const scopes = $derived(
    tests.length
      ? [
          ...tests.map((t) => [t.id, testLabel(t)] as const),
          [ALL_TESTS, "すべて"] as const,
        ]
      : [],
  );
  const scope = $derived.by(() => {
    const chosen = statsScope.vocab;
    if (chosen && scopes.some(([k]) => k === chosen)) return chosen;
    return (
      latestTestId(
        tests,
        vocabHistory.attempts,
        (t) => new Set(cocetTestWords(t, null).map(String)),
      ) ?? ALL_TESTS
    );
  });
  const test = $derived(tests.find((t) => t.id === scope) ?? null);
  /** 範囲の単語と名前（テストがなければホームで選んだ範囲） */
  const selection = $derived(
    tests.length
      ? {
          words: wordsInScope(vocabWords.list, tests, test, tried),
          label: test ? testLabel(test) : "すべて",
        }
      : vocabWords.selected(),
  );
  const ids = $derived(selection.words.map((w) => String(w.n)));
  const idSet = $derived(new Set(ids));
  const byWord = $derived(statsByWord(vocabHistory.attempts, vocabWords.list));
  const progress = $derived(progressOf(ids, tried, vocabHistory.review));
  const items = $derived(
    vocabItems(selection.words, byWord, vocabHistory.review),
  );
  const weak = $derived(weakVocab(items, DEFAULT_CONFIG.weakMinAttempts));
  const inScope = $derived(
    vocabHistory.attempts.filter((a) => idSet.has(a.questionId)),
  );
  const answered = $derived(tally(inScope));
  const nights = $derived(
    nightsOf(vocabHistory.attempts, DEFAULT_CONFIG.graduateStreak, idSet),
  );
  const sections = $derived(
    vocabSections(
      selection.words,
      test ? [test] : tests,
      tried,
      vocabHistory.review,
      tallyMap(vocabHistory.attempts),
    ),
  );

  // くわしく（範囲の記録のモードごと）
  const modes = $derived(statsByMode(inScope));

  const toWords = (list: readonly string[]): Word[] =>
    list.map((id) => vocabWords.get(id)).filter((w) => w !== undefined);
  const rangeOf = (ws: readonly Word[]) => {
    const ns = ws.map((w) => w.n);
    return { from: Math.min(...ns), to: Math.max(...ns) };
  };

  /** 選んだ単語で小テスト形式のテストをする（例文に語がある単語から10問） */
  async function start(list: string[], review = false) {
    const ws = toWords(list).filter((w) => blankInfo(w) !== null);
    if (!ws.length) return;
    const paper = buildPaper(
      "exam",
      shuffle(ws, Math.random),
      selection.words,
      vocabWords.list,
      Math.random,
    );
    await launchPaper(
      paper,
      rangeOf(ws),
      review,
      ws.map((w) => w.n),
      selection.label,
    );
  }

  /** 選んだ単語をカードで覚える */
  function practice(list: string[]) {
    const ws = toWords(list);
    if (!ws.length) return;
    vocabStudy.start(
      "flash",
      ws,
      rangeOf(ws),
      false,
      ws.map((w) => w.n),
    );
    router.go("en/study");
  }
</script>

<StatsView
  title="英単語の統計"
  back="#/en"
  unit="語"
  noun="単語"
  groupNoun={tests.length ? "小テスト" : "区切り"}
  {scopes}
  {scope}
  onscope={(k) => (statsScope.vocab = k)}
  startVerb="小テスト"
  startMax={EXAM_SIZE}
  {progress}
  {answered}
  {nights}
  {sections}
  {items}
  {weak}
  matches={(item, q) => matchesWord(item.word, q)}
  placeholder="英単語・意味・番号で探す"
  onstart={(list) => start(list)}
  onreview={() => start(progress.ids.review, true)}
  onpractice={practice}
>
  {#snippet badge()}
    <span
      class="rounded-full bg-stone-200 px-3 py-1 text-sm text-stone-700"
      data-testid="test-badge">{selection.label}</span
    >
  {/snippet}
  {#snippet label(item: VocabItem)}
    <span class="flex items-baseline gap-2">
      <span class="text-lg font-bold" lang="en">{item.word.en}</span>
      <span class="text-xs text-stone-500">{item.n}</span>
    </span>
    <span class="line-clamp-1 text-sm text-stone-600"
      ><Meaning ja={item.word.ja} /></span
    >
  {/snippet}
  {#snippet extra()}
    <details class="{card} space-y-3" data-testid="stats-more">
      <summary class="cursor-pointer font-bold">くわしく（モードごと）</summary>
      <h3 class="pt-3 font-bold">モードごと</h3>
      <table class="w-full text-left">
        <thead class="text-sm text-stone-500">
          <tr>
            <th class="p-2">モード</th><th class="p-2">解答</th><th class="p-2"
              >正答</th
            ><th class="p-2">正答率</th>
          </tr>
        </thead>
        <tbody>
          {#each modes as m (m.mode)}
            <tr class="border-t border-stone-100">
              <td class="p-2">{MODE_INFO[m.mode].title}</td>
              <td class="p-2">{m.total}</td>
              <td class="p-2">{m.correct}</td>
              <td class="p-2">{formatRate(m.rate)}</td>
            </tr>
          {:else}
            <tr
              ><td class="p-2 text-stone-500" colspan="4"
                >まだ記録がありません</td
              ></tr
            >
          {/each}
        </tbody>
      </table>
    </details>
  {/snippet}
</StatsView>
