<script lang="ts">
  import { onMount } from "svelte";
  import Dialog from "./components/Dialog.svelte";
  import { btn } from "./components/buttons";
  import AnswerScreen from "./screens/kanji/AnswerScreen.svelte";
  import GradingScreen from "./screens/kanji/GradingScreen.svelte";
  import HomeScreen from "./screens/kanji/HomeScreen.svelte";
  import KanjiListScreen from "./screens/kanji/ListScreen.svelte";
  import ResultScreen from "./screens/kanji/ResultScreen.svelte";
  import PracticeScreen from "./screens/kanji/PracticeScreen.svelte";
  import ReviewScreen from "./screens/kanji/ReviewScreen.svelte";
  import StatsScreen from "./screens/kanji/StatsScreen.svelte";
  import SettingsScreen from "./screens/common/SettingsScreen.svelte";
  import SetupScreen from "./screens/kanji/SetupScreen.svelte";
  import TrialScreen from "./screens/common/TrialScreen.svelte";
  import TopScreen from "./screens/common/TopScreen.svelte";
  import VocabHomeScreen from "./screens/vocab/HomeScreen.svelte";
  import VocabListScreen from "./screens/vocab/ListScreen.svelte";
  import VocabStatsScreen from "./screens/vocab/StatsScreen.svelte";
  import VocabStudyScreen from "./screens/vocab/StudyScreen.svelte";
  import VocabWriteScreen from "./screens/vocab/AnswerScreen.svelte";
  import VocabGradeScreen from "./screens/vocab/GradingScreen.svelte";
  import VocabResultScreen from "./screens/vocab/ResultScreen.svelte";
  import { kanjiQuiz } from "./state/kanji/quiz.svelte";
  import { history } from "./state/kanji/history.svelte";
  import { launcher } from "./state/launcher.svelte";
  import { questions } from "./state/kanji/questions.svelte";
  import { isVocabRoute, router } from "./state/router.svelte";
  import { vocabHistory } from "./state/vocab/history.svelte";
  import { vocabWords } from "./state/vocab/words.svelte";
  import { vocabQuiz } from "./state/vocab/quiz.svelte";
  import { requestPersist } from "./storage/persist";

  let startupError = $state("");
  let vocabError = $state("");
  let vocabStarted = false;

  onMount(async () => {
    try {
      await Promise.all([
        questions.load(),
        history.load(),
        kanjiQuiz.checkPending(),
      ]);
      // 漢字の画面を開いていて未完了の回があれば、漢字のホームで「再開 / 破棄」を聞く（仕様書 4.4）
      const r = router.current;
      if (kanjiQuiz.pending && r !== "top" && !isVocabRoute(r))
        router.go("home", true);
      void requestPersist();
      // 英単語の記録も読んでおく（JSONの書き出しに入れるため。データ本体は英単語の画面で読む）
      void vocabHistory.load().catch(() => {});
    } catch (e) {
      startupError = e instanceof Error ? e.message : String(e);
    }
  });

  // 英単語のデータと記録は、英単語の画面を開いたときに読み込む
  $effect(() => {
    if (!isVocabRoute(router.current) || vocabStarted) return;
    vocabStarted = true;
    void (async () => {
      try {
        await Promise.all([
          vocabWords.load(),
          vocabHistory.load(),
          vocabQuiz.checkPending(),
        ]);
        // 途中の書き取りがあれば、英単語のホームで「再開 / 破棄」を聞く
        if (vocabQuiz.pending && router.current !== "en") router.go("en", true);
      } catch (e) {
        vocabError = e instanceof Error ? e.message : String(e);
      }
    })();
  });

  const ready = $derived(questions.status === "ready" && history.loaded);
  const vocabReady = $derived(
    vocabWords.status === "ready" && vocabHistory.loaded,
  );
</script>

{#if router.current === "top"}
  <TopScreen />
{:else if isVocabRoute(router.current)}
  {#if vocabError || vocabWords.status === "error"}
    <main class="p-6">
      <p class="text-red-700" role="alert">
        英単語のデータを読み込めませんでした: {vocabError ||
          vocabWords.errorMessage}
      </p>
      <button class="{btn.secondary} mt-4" onclick={() => location.reload()}
        >再読み込み</button
      >
    </main>
  {:else if !vocabReady}
    <main
      class="flex min-h-full items-center justify-center p-6 text-stone-500"
    >
      読み込み中…
    </main>
  {:else if router.current === "en/list"}
    <VocabListScreen />
  {:else if router.current === "en/stats"}
    <VocabStatsScreen />
  {:else if router.current === "en/study"}
    <VocabStudyScreen />
  {:else if router.current === "en/write"}
    <VocabWriteScreen />
  {:else if router.current === "en/grade"}
    <VocabGradeScreen />
  {:else if router.current === "en/result"}
    <VocabResultScreen />
  {:else}
    <VocabHomeScreen />
  {/if}
{:else if startupError || questions.status === "error"}
  <main class="p-6">
    <p class="text-red-700" role="alert">
      読み込みに失敗しました: {startupError || questions.errorMessage}
    </p>
    <button class="{btn.secondary} mt-4" onclick={() => location.reload()}
      >再読み込み</button
    >
  </main>
{:else if !ready}
  <main class="flex min-h-full items-center justify-center p-6 text-stone-500">
    読み込み中…
  </main>
{:else if router.current === "setup"}
  <SetupScreen />
{:else if router.current === "review"}
  <ReviewScreen />
{:else if router.current === "practice"}
  <PracticeScreen />
{:else if router.current === "stats"}
  <StatsScreen />
{:else if router.current === "list"}
  <KanjiListScreen />
{:else if router.current === "answer"}
  <AnswerScreen />
{:else if router.current === "grading"}
  <GradingScreen />
{:else if router.current === "result"}
  <ResultScreen />
{:else if router.current === "settings"}
  <SettingsScreen />
{:else if router.current === "trial"}
  <TrialScreen />
{:else}
  <HomeScreen />
{/if}

<Dialog
  open={launcher.waiting !== null}
  title="途中の{launcher.waiting?.noun ?? '回'}があります"
>
  採点が終わっていない{launcher.waiting?.noun ??
    "回"}があります。破棄して新しく始めますか？（破棄した{launcher.waiting
    ?.noun ?? "回"}は統計に記録されません）
  {#snippet actions()}
    <button class={btn.secondary} onclick={() => launcher.cancel()}
      >やめる</button
    >
    <button class={btn.danger} onclick={() => launcher.confirm()}
      >破棄して始める</button
    >
  {/snippet}
</Dialog>
