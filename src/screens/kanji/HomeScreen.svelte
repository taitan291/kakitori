<script lang="ts">
  import PendingBanner from "../../components/PendingBanner.svelte";
  import ScreenHeader from "../../components/ScreenHeader.svelte";
  import UpdateBanner from "../../components/UpdateBanner.svelte";
  import { btn, card } from "../../components/buttons";
  import { readLocal, writeLocal } from "../../storage/local";
  import { getLastExportAt } from "../../storage/meta";
  import { kanjiQuiz } from "../../state/kanji/quiz.svelte";
  import { history } from "../../state/kanji/history.svelte";
  import { router } from "../../state/router.svelte";
  import { isIOS, isStandalone } from "../../state/pwa.svelte";
  import { questions } from "../../state/kanji/questions.svelte";
  import { formatRemaining } from "../../domain/format";
  import { testLabel } from "../../domain/tests";

  const INSTALL_HINT_KEY = "kanji-study:install-hint-dismissed";
  let showInstallHint = $state(
    isIOS() && !isStandalone() && readLocal(INSTALL_HINT_KEY) !== "1",
  );
  function dismissInstallHint() {
    showInstallHint = false;
    writeLocal(INSTALL_HINT_KEY, "1");
  }

  const lastExport = getLastExportAt("kanji");

  /** 選んでいるテストの中の復習リストの件数 */
  const reviewCount = $derived(
    questions.list.filter((q) => history.review.has(q.id)).length,
  );
  const breakdown = $derived(history.breakdownIn(questions.scope));
  /** 進める先のリンク。テストを1つも選んでいなければ押せないリンクにする */
  const go = (href: string) =>
    questions.noneSelected
      ? { role: "link", "aria-disabled": "true" as const }
      : { href };
  const countIn = (rounds: readonly number[]) => {
    const set = new Set(rounds);
    return questions.all.filter((q) => set.has(q.round)).length;
  };
</script>

<div
  class="mx-auto max-w-2xl space-y-6 p-4 pt-[max(1rem,env(safe-area-inset-top))]"
>
  <ScreenHeader
    title="漢字の書き取り"
    back="#/"
    backLabel="トップ"
    large
    settings
  />

  <UpdateBanner />

  {#if showInstallHint}
    <div class="rounded-2xl border border-sky-300 bg-sky-50 p-4" role="note">
      <p class="mb-2">
        Safari の共有ボタンから<strong>「ホーム画面に追加」</strong
        >して、そこから開いて使ってください。
        ブラウザのまま使うと、7日間開かなかったときに記録が消えることがあります。
      </p>
      <button class={btn.small} onclick={dismissInstallHint}>閉じる</button>
    </div>
  {/if}

  {#if kanjiQuiz.pending}
    <PendingBanner
      text="途中の回（{kanjiQuiz.pending.quiz.questionIds
        .length} 問）があります。"
      onresume={() => {
        kanjiQuiz.resumePending();
        router.go(kanjiQuiz.route);
      }}
      ondiscard={() => kanjiQuiz.discardPending()}
    />
  {/if}

  {#if questions.tests.length > 1}
    <div
      class="{card} space-y-2"
      role="group"
      aria-labelledby="kanji-tests-head"
      data-testid="kanji-tests"
    >
      <p id="kanji-tests-head" class="font-bold">
        テスト<span class="ml-2 text-base font-normal text-stone-500"
          >{questions.list.length} 問</span
        >
      </p>
      <div class="flex flex-col gap-1">
        {#each questions.tests as t (t.id)}
          {@const on = questions.isSelected(t.id)}
          <label class="flex min-h-12 items-center gap-3 text-lg">
            <input
              type="checkbox"
              class="h-6 w-6 shrink-0"
              checked={on}
              onchange={(e) =>
                questions.toggleTest(t.id, e.currentTarget.checked)}
            />
            <span
              >{testLabel(t)}<span class="ml-1 text-base text-stone-500"
                >（{countIn(t.rounds)} 問）</span
              ></span
            >
          </label>
        {/each}
      </div>
      {#if questions.noneSelected}
        <p
          class="rounded-lg bg-amber-50 p-3 text-amber-900"
          role="alert"
          data-testid="kanji-tests-none"
        >
          テストを1つ以上選んでください。選ぶまで、出題・復習・練習・漢字一覧・統計には進めません。
        </p>
      {/if}
      {#if questions.selectedTests}
        <button class={btn.small} onclick={() => questions.selectTests(null)}>
          すべてのテストを選ぶ
        </button>
      {/if}
    </div>
  {:else if questions.tests.length === 1}
    <p class="text-stone-600" data-testid="kanji-test-name">
      テスト: {testLabel(questions.tests[0]!)}
    </p>
  {/if}

  <!-- テストを1つも選んでいないときは、どこにも進めない（href を外して押せなくする） -->
  <div class="grid gap-3" class:locked={questions.noneSelected}>
    <a {...go("#/setup")} class="{btn.primary} min-h-16 text-xl">出題する</a>
    <a {...go("#/review")} class="{btn.secondary} min-h-16 text-xl">
      復習する<span class="ml-2 text-base text-stone-500"
        >（{reviewCount}件）</span
      >
    </a>
    <a {...go("#/practice")} class="{btn.secondary} min-h-14">練習する</a>
    <div class="grid grid-cols-2 gap-3">
      <a {...go("#/list")} class="{btn.secondary} min-h-14">漢字一覧</a>
      <a {...go("#/stats")} class="{btn.secondary} min-h-14">統計</a>
    </div>
  </div>

  <section class={card}>
    <h2 class="mb-2 font-bold">復習リスト</h2>
    <p>
      <span class="text-2xl font-bold" data-testid="review-count"
        >{reviewCount}</span
      >
      件
    </p>
    {#if reviewCount === 0}
      <p class="mt-1 text-sm text-stone-500">×が付いた問題がここに入ります。</p>
    {:else if breakdown.length > 1}
      <p
        class="mt-1 text-sm break-keep text-stone-500"
        data-testid="review-remaining"
      >
        外れるまで {formatRemaining(breakdown)}
      </p>
    {/if}
  </section>

  <section class="text-sm text-stone-600">
    <p>これまでの解答: {history.attempts.length} 問</p>
    {#if lastExport}<p>
        最後の書き出し: {lastExport.toLocaleString("ja-JP")}
      </p>{/if}
  </section>
</div>

<style>
  .locked a {
    opacity: 0.4;
    pointer-events: none;
  }
</style>
