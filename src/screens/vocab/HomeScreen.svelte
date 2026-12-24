<script lang="ts">
  import { untrack } from "svelte";
  import CountPicker from "../../components/CountPicker.svelte";
  import PendingBanner from "../../components/PendingBanner.svelte";
  import ScreenHeader from "../../components/ScreenHeader.svelte";
  import UpdateBanner from "../../components/UpdateBanner.svelte";
  import Icon from "../../components/Icon.svelte";
  import { btn, card } from "../../components/buttons";
  import {
    isTestMode,
    needsSentence,
    type VocabMode,
  } from "../../domain/vocab/modes";
  import { buildPaper } from "../../domain/vocab/paper";
  import {
    parseRangeInput,
    sanitizeVocabRange,
  } from "../../domain/vocab/records";
  import {
    formatWordList,
    quizLabel,
    setTestPick,
    testLabel,
    picksLabel,
    toggleQuizPick,
    type CocetTest,
  } from "../../domain/tests";
  import { wordsSummary } from "../../domain/vocab/stats";
  import { blankInfo } from "../../domain/vocab/words";
  import { router } from "../../state/router.svelte";
  import { vocabHistory } from "../../state/vocab/history.svelte";
  import { vocabSettings } from "../../state/vocab/settings.svelte";
  import { settings } from "../../state/settings.svelte";
  import { vocabStudy } from "../../state/vocab/study.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { vocabQuiz } from "../../state/vocab/quiz.svelte";
  import { candidateWords, countFor, launchPaper, pickWords } from "./start";
  import ModeTiles from "./ModeTiles.svelte";

  /** 英単語のホーム（仕様書 13.3）: 範囲、出題する単語、問題数、小テスト・テスト（4択）・テスト（書く）・練習のモードを選ぶ */
  const initial = untrack(() =>
    sanitizeVocabRange(vocabSettings.value.range, vocabWords.max),
  );
  let fromText = $state(String(initial.from));
  let toText = $state(String(initial.to));
  let notice = $state("");
  /** 例文が届くのを待ってから始めるところ */
  let starting = $state(false);

  const parsed = $derived(parseRangeInput(fromText, toText, vocabWords.max));
  const range = $derived(parsed.ok ? parsed.range : initial);
  // 範囲を定期テスト（小テストの組み合わせ）で決めるとき（仕様書 9.6）。テストをまたいで選べる
  const picks = $derived(
    vocabWords.tests.length > 0 ? vocabSettings.value.picks : null,
  );
  const words = $derived(
    picks
      ? vocabWords.inPicks(picks)
      : vocabWords.inRange(range.from, range.to),
  );
  const ok = $derived(picks ? words.length > 0 : parsed.ok);
  /** 記録に残す範囲（テストのときは、選んだ単語の最初から最後まで） */
  const sessionRange = $derived(
    picks
      ? words.length
        ? { from: words[0]!.n, to: words[words.length - 1]!.n }
        : null
      : parsed.ok
        ? parsed.range
        : null,
  );
  const summary = $derived(wordsSummary(vocabHistory.attempts, words));

  /** 範囲の決め方を変える。定期テストにしたときは、いちばん新しいテストをすべて選ぶ */
  function chooseMode(mode: string) {
    const newest = vocabWords.tests[0];
    vocabSettings.update({
      picks: mode === "test" && newest ? { [newest.id]: null } : null,
    });
  }

  function isQuizOn(t: CocetTest, name: string) {
    if (!picks || !(t.id in picks)) return false;
    const on = picks[t.id];
    return !on || on.includes(name);
  }

  function toggleQuiz(t: CocetTest, name: string) {
    if (picks) vocabSettings.update({ picks: toggleQuizPick(picks, t, name) });
  }

  /** そのテストの小テストをまとめて選ぶ・外す */
  function setTest(t: CocetTest, on: boolean) {
    if (picks)
      vocabSettings.update({
        picks: setTestPick(picks, t, on ? null : undefined),
      });
  }

  const reviewInRange = $derived(
    words.filter((w) => vocabHistory.review.has(String(w.n))).length,
  );
  const withSentence = $derived(words.filter((w) => blankInfo(w)).length);
  const target = $derived(vocabSettings.value.target);
  const targetCount = $derived(
    target === "review" ? reviewInRange : words.length,
  );

  // 正しい範囲になったら保存する（次に開いたときに復元）
  $effect(() => {
    if (!parsed.ok) return;
    const r = parsed.range;
    const saved = untrack(() => vocabSettings.value.range);
    if (saved?.from !== r.from || saved?.to !== r.to)
      untrack(() => vocabSettings.update({ range: r }));
  });

  const summaryRow =
    "flex min-h-14 cursor-pointer list-none items-center gap-3";
  let rangeOpen = $state(false);
  let targetOpen = $state(false);
  // 範囲が正しくないときは開いて、どこを直すか見せる
  $effect(() => {
    if (!ok) rangeOpen = true;
  });
  const rangeText = $derived(
    `${picks ? picksLabel(vocabWords.tests, picks) : parsed.ok ? `${range.from}〜${range.to}` : "—"}・${words.length}語`,
  );
  const targetText = $derived(
    `${target === "review" ? `復習リスト（${reviewInRange}語）` : "全部"}・${
      vocabSettings.value.count > 0
        ? Math.min(vocabSettings.value.count, targetCount)
        : targetCount
    }問`,
  );

  async function start(mode: VocabMode) {
    notice = "";
    // 例文はホームを出したあとで読んでいるので、まだなら待つ
    if (!vocabWords.sentencesReady) {
      if (starting) return;
      starting = true;
      const loaded = await vocabWords.loadSentences();
      starting = false;
      // 待つ間に別の画面へ移っていたら始めない
      if (router.current !== "en") return;
      if (!loaded) {
        notice =
          "例文を読み込めませんでした。電波のある所で、もう一度押してください。";
        return;
      }
    }
    const r = sessionRange;
    if (!ok || !r) return;
    const review = target === "review" ? vocabHistory.review : null;
    const list = candidateWords(words, mode, review);
    if (list.length === 0) {
      notice =
        target === "review"
          ? "この範囲の復習リストに、このモードで出せる単語がありません。"
          : needsSentence(mode)
            ? "この範囲には例文のある単語がありません。範囲を変えてください。"
            : "この範囲には単語がありません。";
      return;
    }
    const picked = pickWords(list, countFor(mode, vocabSettings.value.count));
    // テストの回は飛び飛びに選べるので、選んだ単語も渡す（結果画面の「続ける」で使う）
    const pool = picks ? words.map((w) => w.n) : null;
    if (isTestMode(mode)) {
      const paper = buildPaper(
        mode,
        picked,
        words,
        vocabWords.list,
        Math.random,
      );
      await launchPaper(
        paper,
        r,
        target === "review",
        pool,
        picks ? picksLabel(vocabWords.tests, picks) : undefined,
      );
    } else {
      vocabStudy.start(mode, picked, r, target === "review", pool);
      router.go("en/study");
    }
  }
</script>

<div
  class="mx-auto max-w-2xl space-y-5 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16"
>
  <ScreenHeader title="英単語" back="#/" backLabel="トップ" large settings />

  <UpdateBanner />

  {#if vocabQuiz.pending}
    <PendingBanner
      text="途中のテスト（{vocabQuiz.pending.quiz.questionIds
        .length} 問）があります。"
      onresume={() => {
        vocabQuiz.resumePending();
        router.go(vocabQuiz.route);
      }}
      ondiscard={() => vocabQuiz.discardPending()}
    />
  {/if}

  <!-- 範囲と出す単語は1行の要約にたたみ、押すと開く（2026-12-08 ユーザー要望「使いにくい」。iPhone で2画面以上あったため） -->
  <section class="{card} divide-y divide-stone-200 py-1">
    <details bind:open={rangeOpen} data-testid="vocab-range-box">
      <summary class={summaryRow}>
        <span class="font-bold">範囲</span>
        <span
          class="ml-auto min-w-0 truncate text-stone-600"
          data-testid="range-summary">{rangeText}</span
        >
        <Icon name="next" class="chev size-5 text-stone-400" />
      </summary>
      <div class="space-y-3 pb-3">
        {#if vocabWords.tests.length > 0}
          <select
            class="min-h-12 w-full rounded-lg border border-stone-300 bg-white px-3 text-lg"
            aria-label="範囲の決め方"
            data-testid="vocab-range-mode"
            value={picks ? "test" : "number"}
            onchange={(e) => chooseMode(e.currentTarget.value)}
          >
            <option value="test">テストから選ぶ</option>
            <option value="number">番号で指定</option>
          </select>
        {/if}
        {#if picks}
          <div class="space-y-3" data-testid="vocab-tests">
            {#each vocabWords.tests as t (t.id)}
              {@const n = t.quizzes.filter((q) => isQuizOn(t, q.name)).length}
              <div
                class="rounded-xl border border-stone-200 p-3"
                data-testid="vocab-test-group"
              >
                <label class="mb-2 flex min-h-11 w-fit items-center gap-2">
                  <input
                    type="checkbox"
                    class="size-5"
                    checked={n === t.quizzes.length}
                    indeterminate={n > 0 && n < t.quizzes.length}
                    onchange={(e) => setTest(t, e.currentTarget.checked)}
                  />
                  <span class="font-bold">{testLabel(t)}</span>
                </label>
                <div class="flex flex-wrap gap-2" data-testid="vocab-quizzes">
                  {#each t.quizzes as q (q.name)}
                    <label
                      class="flex min-h-11 items-center gap-2 rounded-lg border border-stone-300 px-3"
                    >
                      <input
                        type="checkbox"
                        class="size-5"
                        checked={isQuizOn(t, q.name)}
                        onchange={() => toggleQuiz(t, q.name)}
                      />
                      <span
                        >{quizLabel(q)}<span class="ml-1 text-sm text-stone-500"
                          >{formatWordList(q.words)}</span
                        ></span
                      >
                    </label>
                  {/each}
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <div class="flex flex-wrap items-end gap-3">
            <label class="flex flex-col text-sm text-stone-600">
              開始
              <input
                bind:value={fromText}
                inputmode="numeric"
                autocomplete="off"
                aria-label="開始番号"
                aria-invalid={!parsed.ok}
                class="min-h-12 w-28 rounded-lg border border-stone-300 px-3 text-xl text-stone-900"
              />
            </label>
            <span class="pb-3 text-xl">〜</span>
            <label class="flex flex-col text-sm text-stone-600">
              終了
              <input
                bind:value={toText}
                inputmode="numeric"
                autocomplete="off"
                aria-label="終了番号"
                aria-invalid={!parsed.ok}
                class="min-h-12 w-28 rounded-lg border border-stone-300 px-3 text-xl text-stone-900"
              />
            </label>
            <span class="pb-3 text-sm text-stone-500"
              >全 {vocabWords.max} 語</span
            >
          </div>
        {/if}
        {#if ok}
          <p data-testid="range-words">
            <strong>{words.length}</strong> 語
            {#if summary.words}
              <span class="text-sm text-stone-600"
                >・これまでに {summary.words} 語に挑戦・正答率 {Math.round(
                  summary.rate * 100,
                )}%</span
              >
            {/if}
          </p>
        {:else}
          <p class="text-red-700" role="alert">
            {picks || parsed.ok
              ? "小テストを1つ以上選んでください"
              : parsed.error}
          </p>
        {/if}
      </div>
    </details>
    <details bind:open={targetOpen} data-testid="vocab-target-box">
      <summary class={summaryRow}>
        <span class="font-bold">出す単語</span>
        <span
          class="ml-auto min-w-0 truncate text-stone-600"
          data-testid="target-summary">{targetText}</span
        >
        <Icon name="next" class="chev size-5 text-stone-400" />
      </summary>
      <div class="space-y-3 pb-3">
        <div class="flex flex-wrap gap-x-5 gap-y-1">
          <label class="flex min-h-11 items-center gap-2">
            <input
              type="radio"
              class="size-5"
              checked={target === "all"}
              onchange={() => vocabSettings.update({ target: "all" })}
            />
            範囲のすべて
          </label>
          <label class="flex min-h-11 items-center gap-2">
            <input
              type="radio"
              class="size-5"
              checked={target === "review"}
              onchange={() => vocabSettings.update({ target: "review" })}
            />
            範囲の復習リスト<span class="text-sm text-stone-500"
              >（<span data-testid="vocab-review-count">{reviewInRange}</span
              >語）</span
            >
          </label>
        </div>
        <h3 class="font-bold">問題数</h3>
        <CountPicker
          value={vocabSettings.value.count}
          max={targetCount}
          onchange={(n) => {
            if (n !== untrack(() => vocabSettings.value.count))
              vocabSettings.update({ count: n });
          }}
        />
        <label class="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            class="size-5 shrink-0"
            checked={settings.value.gradeEach}
            onchange={(e) =>
              settings.update({ gradeEach: e.currentTarget.checked })}
          />
          <span
            >書いて答えるテストを1問ずつ採点する<span
              class="block text-sm text-stone-500"
              >紙面の小テストはまとめて採点</span
            ></span
          >
        </label>
        {#if vocabWords.sentencesReady && withSentence < words.length}
          <p class="text-sm text-stone-500">
            小テストとテストは、例文のある {withSentence} 語から出ます。
          </p>
        {/if}
      </div>
    </details>
  </section>

  {#if notice}<p class="text-red-700" role="alert">{notice}</p>{/if}
  {#if starting}<p class="text-stone-500" role="status">
      例文を読み込み中…
    </p>{/if}

  <ModeTiles disabled={!ok} onstart={start} />

  <!-- 一覧・統計は漢字のホームと同じ2列の大きいボタン -->
  <div class="grid grid-cols-2 gap-3">
    <a href="#/en/list" class="{btn.secondary} min-h-14">単語一覧</a>
    <a href="#/en/stats" class="{btn.secondary} min-h-14">統計</a>
  </div>
</div>

<style>
  details[open] > summary :global(.chev) {
    transform: rotate(90deg);
  }
  summary::-webkit-details-marker {
    display: none;
  }
</style>
