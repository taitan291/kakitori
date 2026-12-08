<script lang="ts">
  import StatsView from "../../components/stats/StatsView.svelte";
  import { card } from "../../components/buttons";
  import { DEFAULT_CONFIG } from "../../domain/config";
  import { formatRate } from "../../domain/format";
  import { nightsOf, progressOf, triedIds } from "../../domain/progress";
  import { shuffle } from "../../domain/random";
  import { tally } from "../../domain/tally";
  import { MODE_INFO } from "../../domain/vocab/modes";
  import { buildPaper } from "../../domain/vocab/paper";
  import { blankInfo, type Word } from "../../domain/vocab/words";
  import { formatWordList, quizLabel, testLabel } from "../../domain/tests";
  import {
    matchesWord,
    statsByBlock,
    statsByMode,
    statsByTest,
    statsByWord,
    vocabItems,
    vocabSections,
    weakVocab,
    type VocabItem,
  } from "../../domain/vocab/stats";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabSettings } from "../../state/vocab/settings.svelte";
  import { vocabStudy } from "../../state/vocab/study.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { launcher } from "../../state/launcher.svelte";
  import { router } from "../../state/router.svelte";
  import Meaning from "./Meaning.svelte";
  import { makeSheet } from "./sheet-make";

  /** 英単語の統計（仕様書 13.6）。漢字の統計と同じ形で、範囲はホームで選んだもの */
  const selection = $derived(vocabWords.selected());
  const ids = $derived(selection.words.map((w) => String(w.n)));
  const idSet = $derived(new Set(ids));
  const tried = $derived(triedIds(vocabHistory.attempts));
  const byWord = $derived(statsByWord(vocabHistory.attempts, vocabWords.list));
  const progress = $derived(progressOf(ids, tried, vocabHistory.review));
  const items = $derived(
    vocabItems(selection.words, byWord, vocabHistory.review),
  );
  const weak = $derived(weakVocab(items, DEFAULT_CONFIG.weakMinAttempts));
  const answered = $derived(
    tally(vocabHistory.attempts.filter((a) => idSet.has(a.questionId))),
  );
  const nights = $derived(
    nightsOf(vocabHistory.attempts, DEFAULT_CONFIG.graduateStreak, idSet),
  );
  const sections = $derived(
    vocabSections(
      selection.words,
      selection.tests,
      vocabSettings.value.picks,
      tried,
      vocabHistory.review,
    ),
  );

  // くわしく（すべての記録）
  const blocks = $derived(
    statsByBlock(vocabHistory.attempts, vocabWords.list).filter(
      (b) => b.total > 0,
    ),
  );
  const modes = $derived(statsByMode(vocabHistory.attempts));
  const byTest = $derived(statsByTest(vocabHistory.attempts, vocabWords.tests));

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
    const sheet = await makeSheet(paper, selection.label);
    await launcher.launchVocab(paper, rangeOf(ws), review, sheet);
  }

  /** 選んだ単語をカードで覚える */
  function practice(list: string[]) {
    const ws = toWords(list);
    if (!ws.length) return;
    vocabStudy.start("flash", ws, rangeOf(ws), false);
    router.go("en/study");
  }
</script>

<StatsView
  title="英単語の統計"
  back="#/en"
  unit="語"
  noun="単語"
  groupNoun={selection.tests.length ? "小テスト" : "区切り"}
  startVerb="小テスト"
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
      <summary class="cursor-pointer font-bold"
        >くわしく（テストごと・100語ごと・モードごと）</summary
      >
      {#if byTest.length}
        <h3 class="pt-3 font-bold">テストごと</h3>
        {#each byTest as t (t.test.id)}
          <table class="w-full text-left" data-testid="vocab-test-stats">
            <caption class="p-2 text-left text-sm font-bold text-stone-600"
              >{testLabel(t.test)}</caption
            >
            <thead class="text-sm text-stone-500">
              <tr>
                <th class="p-2">範囲</th><th class="p-2">挑戦</th><th
                  class="p-2">解答</th
                ><th class="p-2">正答率</th>
              </tr>
            </thead>
            <tbody>
              {#each t.quizzes as q (q.quiz.name)}
                <tr class="border-t border-stone-100">
                  <td class="p-2"
                    >{quizLabel(q.quiz)}<span
                      class="block text-xs text-stone-500"
                      >{formatWordList(q.quiz.words)}</span
                    ></td
                  >
                  <td class="p-2">{q.tried} / {q.size}</td>
                  <td class="p-2">{q.total}</td>
                  <td class="p-2">{q.total ? formatRate(q.rate) : "—"}</td>
                </tr>
              {/each}
              <tr class="border-t-2 border-stone-300 font-bold">
                <td class="p-2">合計</td>
                <td class="p-2">{t.tried} / {t.size}</td>
                <td class="p-2">{t.total}</td>
                <td class="p-2">{t.total ? formatRate(t.rate) : "—"}</td>
              </tr>
            </tbody>
          </table>
        {/each}
      {/if}
      <h3 class="pt-3 font-bold">100語ごと</h3>
      <table class="w-full text-left">
        <thead class="text-sm text-stone-500">
          <tr>
            <th class="p-2">番号</th><th class="p-2">挑戦</th><th class="p-2"
              >解答</th
            ><th class="p-2">正答率</th>
          </tr>
        </thead>
        <tbody>
          {#each blocks as b (b.from)}
            <tr class="border-t border-stone-100">
              <td class="p-2">{b.from}〜{b.to}</td>
              <td class="p-2">{b.tried} / {b.size}</td>
              <td class="p-2">{b.total}</td>
              <td class="p-2">{formatRate(b.rate)}</td>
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
