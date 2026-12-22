<script lang="ts">
  import { onMount, untrack } from "svelte";
  import Dialog from "./components/Dialog.svelte";
  import { btn } from "./components/buttons";
  import { enterScreen } from "./components/motion";
  import LoadGate from "./components/LoadGate.svelte";
  import NotFoundScreen from "./screens/common/NotFoundScreen.svelte";
  import SettingsScreen from "./screens/common/SettingsScreen.svelte";
  import TopScreen from "./screens/common/TopScreen.svelte";
  import TrialScreen from "./screens/common/TrialScreen.svelte";
  import KanjiAnswerScreen from "./screens/kanji/AnswerScreen.svelte";
  import KanjiGradingScreen from "./screens/kanji/GradingScreen.svelte";
  import KanjiHomeScreen from "./screens/kanji/HomeScreen.svelte";
  import KanjiListScreen from "./screens/kanji/ListScreen.svelte";
  import KanjiPracticeScreen from "./screens/kanji/PracticeScreen.svelte";
  import KanjiResultScreen from "./screens/kanji/ResultScreen.svelte";
  import KanjiReviewScreen from "./screens/kanji/ReviewScreen.svelte";
  import KanjiSetupScreen from "./screens/kanji/SetupScreen.svelte";
  import KanjiStatsScreen from "./screens/kanji/StatsScreen.svelte";
  import VocabAnswerScreen from "./screens/vocab/AnswerScreen.svelte";
  import VocabSheetScreen from "./screens/vocab/SheetScreen.svelte";
  import VocabGradingScreen from "./screens/vocab/GradingScreen.svelte";
  import VocabHomeScreen from "./screens/vocab/HomeScreen.svelte";
  import VocabListScreen from "./screens/vocab/ListScreen.svelte";
  import VocabResultScreen from "./screens/vocab/ResultScreen.svelte";
  import VocabStatsScreen from "./screens/vocab/StatsScreen.svelte";
  import VocabStudyScreen from "./screens/vocab/StudyScreen.svelte";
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
      if (
        kanjiQuiz.pending &&
        r !== "top" &&
        r !== "notfound" &&
        !isVocabRoute(r)
      )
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

  const kanjiReady = $derived(questions.status === "ready" && history.loaded);

  // 漢字のテストを1つも選んでいないときは、出題・復習・練習・一覧・統計を開かずにホームへ戻す
  $effect(() => {
    const r = router.current;
    if (
      kanjiReady &&
      questions.noneSelected &&
      (r === "setup" ||
        r === "review" ||
        r === "practice" ||
        r === "list" ||
        r === "stats")
    )
      router.go("home", true);
  });
  const vocabReady = $derived(
    vocabWords.status === "ready" && vocabHistory.loaded,
  );

  // 画面を移ったら、新しい画面を入れる動きを付ける（iPhone の端からのスワイプのように、ブラウザが動かしたときは付けない）
  let shownRoute = router.current;
  $effect(() => {
    const to = router.current;
    if (to === shownRoute) return;
    const from = shownRoute;
    shownRoute = to;
    const app = document.getElementById("app");
    if (app && !router.movedByBrowser) enterScreen(app, from, to);
  });

  // 「途中の回があります」の確認は、出した画面の上だけで聞く。別の画面へ移ったら閉じる
  $effect(() => {
    void router.current;
    untrack(() => launcher.cancel());
  });
</script>

{#if router.current === "top"}
  <TopScreen />
{:else if router.current === "notfound"}
  <NotFoundScreen />
{:else if isVocabRoute(router.current)}
  <LoadGate
    error={vocabError ||
      (vocabWords.status === "error" ? vocabWords.errorMessage : "")}
    errorTitle="英単語のデータを読み込めませんでした"
    ready={vocabReady}
  >
    {#if router.current === "en/list"}
      <VocabListScreen />
    {:else if router.current === "en/stats"}
      <VocabStatsScreen />
    {:else if router.current === "en/study"}
      <VocabStudyScreen />
    {:else if router.current === "en/write"}
      <VocabAnswerScreen />
    {:else if router.current === "en/sheet"}
      <VocabSheetScreen />
    {:else if router.current === "en/grade"}
      <VocabGradingScreen />
    {:else if router.current === "en/result"}
      <VocabResultScreen />
    {:else}
      <VocabHomeScreen />
    {/if}
  </LoadGate>
{:else}
  <LoadGate
    error={startupError ||
      (questions.status === "error" ? questions.errorMessage : "")}
    errorTitle="漢字のデータを読み込めませんでした"
    ready={kanjiReady}
  >
    {#if router.current === "setup"}
      <KanjiSetupScreen />
    {:else if router.current === "review"}
      <KanjiReviewScreen />
    {:else if router.current === "practice"}
      <KanjiPracticeScreen />
    {:else if router.current === "stats"}
      <KanjiStatsScreen />
    {:else if router.current === "list"}
      <KanjiListScreen />
    {:else if router.current === "answer"}
      <KanjiAnswerScreen />
    {:else if router.current === "grading"}
      <KanjiGradingScreen />
    {:else if router.current === "result"}
      <KanjiResultScreen />
    {:else if router.current === "settings"}
      <SettingsScreen />
    {:else if router.current === "trial"}
      <TrialScreen />
    {:else}
      <KanjiHomeScreen />
    {/if}
  </LoadGate>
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
