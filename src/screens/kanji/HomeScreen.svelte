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
    <label class="{card} flex flex-wrap items-center gap-3">
      <span class="font-bold">テスト</span>
      <select
        class="min-h-12 min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 text-lg"
        data-testid="kanji-test"
        value={questions.test?.id ?? ""}
        onchange={(e) => questions.selectTest(e.currentTarget.value || null)}
      >
        <option value="">すべてのテスト（{questions.all.length} 問）</option>
        {#each questions.tests as t (t.id)}
          <option value={t.id}>{testLabel(t)}（{countIn(t.rounds)} 問）</option>
        {/each}
      </select>
    </label>
  {:else if questions.tests.length === 1}
    <p class="text-stone-600" data-testid="kanji-test-name">
      テスト: {testLabel(questions.tests[0]!)}
    </p>
  {/if}

  <div class="grid gap-3">
    <a href="#/setup" class="{btn.primary} min-h-16 text-xl">出題する</a>
    <a href="#/review" class="{btn.secondary} min-h-16 text-xl">
      復習する<span class="ml-2 text-base text-stone-500"
        >（{reviewCount}件）</span
      >
    </a>
    <a href="#/practice" class="{btn.secondary} min-h-14">練習する</a>
    <div class="grid grid-cols-2 gap-3">
      <a href="#/list" class="{btn.secondary} min-h-14">漢字一覧</a>
      <a href="#/stats" class="{btn.secondary} min-h-14">統計</a>
    </div>
  </div>

  <section class={card}>
    <h2 class="mb-2 font-bold">復習リスト</h2>
    <p>
      <span class="text-2xl font-bold" data-testid="review-count"
        >{reviewCount}</span
      >
      件
      {#if breakdown.length > 1}
        <span class="ml-2 text-sm text-stone-500">
          （連続正解 {breakdown.map((n, i) => `${i}回: ${n}`).join(" / ")}）
        </span>
      {/if}
    </p>
  </section>

  <section class="text-sm text-stone-600">
    <p>これまでの解答: {history.attempts.length} 問</p>
    {#if lastExport}<p>
        最後の書き出し: {lastExport.toLocaleString("ja-JP")}
      </p>{/if}
  </section>
</div>
