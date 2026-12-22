<script lang="ts">
  import { onMount, untrack } from "svelte";
  import Dialog from "./components/Dialog.svelte";
  import { btn } from "./components/buttons";
  import { enterScreen } from "./components/motion";
  import LoadGate from "./components/LoadGate.svelte";
  import NotFoundScreen from "./screens/common/NotFoundScreen.svelte";
  import TopScreen from "./screens/common/TopScreen.svelte";
  import KanjiHomeScreen from "./screens/kanji/HomeScreen.svelte";
  import VocabHomeScreen from "./screens/vocab/HomeScreen.svelte";
  import { kanjiQuiz } from "./state/kanji/quiz.svelte";
  import { history } from "./state/kanji/history.svelte";
  import { launcher } from "./state/launcher.svelte";
  import { questions } from "./state/kanji/questions.svelte";
  import { applyWaitingUpdates } from "./state/data-updates";
  import { pwa } from "./state/pwa.svelte";
  import { isHomeRoute, isVocabRoute, router } from "./state/router.svelte";
  import { vocabHistory } from "./state/vocab/history.svelte";
  import { vocabWords } from "./state/vocab/words.svelte";
  import { vocabQuiz } from "./state/vocab/quiz.svelte";
  import { requestPersist } from "./storage/persist";

  let startupError = $state("");
  let vocabError = $state("");
  let vocabStarted = false;

  // トップとホーム以外の画面（screens/rest.ts）。最初の画面を出したあとで読む
  let rest = $state.raw<typeof import("./screens/rest") | null>(null);
  let restError = $state("");
  let restStarted = false;
  function loadRest() {
    if (restStarted) return;
    restStarted = true;
    import("./screens/rest").then(
      (m) => (rest = m),
      (e: unknown) => (restError = e instanceof Error ? e.message : String(e)),
    );
  }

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

  // 英単語のデータと記録は、英単語の画面を開いたときに読み込む（トップでは、少したったら先に読んでおく）
  function loadVocab() {
    if (vocabStarted) return;
    vocabStarted = true;
    void (async () => {
      try {
        await Promise.all([
          vocabWords.load(),
          vocabHistory.load(),
          vocabQuiz.checkPending(),
        ]);
        // 途中の書き取りがあれば、英単語のホームで「再開 / 破棄」を聞く
        const r = router.current;
        if (vocabQuiz.pending && r !== "en" && isVocabRoute(r))
          router.go("en", true);
      } catch (e) {
        vocabError = e instanceof Error ? e.message : String(e);
      }
    })();
  }
  $effect(() => {
    if (isVocabRoute(router.current)) untrack(loadVocab);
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

  /** 今の画面を出せるか（問題データ・記録・画面のプログラムがそろったか） */
  const screenReady = $derived.by(() => {
    const r = router.current;
    if (r === "top" || r === "notfound") return true;
    if (r === "home") return kanjiReady;
    if (r === "en") return vocabReady;
    if (!rest) return false;
    return isVocabRoute(r)
      ? vocabReady && vocabWords.sentencesReady
      : kanjiReady;
  });

  // トップ・ホーム以外を開いているなら、残りの画面をすぐ読む
  $effect(() => {
    const r = router.current;
    if (!isHomeRoute(r) && r !== "notfound") loadRest();
  });
  // 最初の画面を出したら、残りの画面・Service Worker・（トップなら）英単語のデータを読む
  $effect(() => {
    if (!screenReady && !startupError && !vocabError) return;
    loadRest();
    pwa.register();
    if (router.current !== "top") return;
    // 文字のファイルなどの読み込みと重ならないように、少し待つ
    const timer = setTimeout(loadVocab, 1000);
    return () => clearTimeout(timer);
  });

  // トップかホームに戻ったら、待っていた新しい問題データを反映する
  $effect(() => {
    if (isHomeRoute(router.current)) untrack(applyWaitingUpdates);
  });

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
      (vocabWords.status === "error" ? vocabWords.errorMessage : "") ||
      (router.current === "en" ? "" : vocabWords.sentencesError || restError)}
    errorTitle="英単語のデータを読み込めませんでした"
    ready={screenReady}
  >
    {#if router.current === "en" || !rest}
      <VocabHomeScreen />
    {:else if router.current === "en/list"}
      <rest.VocabListScreen />
    {:else if router.current === "en/stats"}
      <rest.VocabStatsScreen />
    {:else if router.current === "en/study"}
      <rest.VocabStudyScreen />
    {:else if router.current === "en/write"}
      <rest.VocabAnswerScreen />
    {:else if router.current === "en/sheet"}
      <rest.VocabSheetScreen />
    {:else if router.current === "en/grade"}
      <rest.VocabGradingScreen />
    {:else if router.current === "en/result"}
      <rest.VocabResultScreen />
    {/if}
  </LoadGate>
{:else}
  <LoadGate
    error={startupError ||
      (questions.status === "error" ? questions.errorMessage : "") ||
      (router.current === "home" ? "" : restError)}
    errorTitle="漢字のデータを読み込めませんでした"
    ready={screenReady}
  >
    {#if router.current === "home" || !rest}
      <KanjiHomeScreen />
    {:else if router.current === "setup"}
      <rest.KanjiSetupScreen />
    {:else if router.current === "review"}
      <rest.KanjiReviewScreen />
    {:else if router.current === "practice"}
      <rest.KanjiPracticeScreen />
    {:else if router.current === "stats"}
      <rest.KanjiStatsScreen />
    {:else if router.current === "list"}
      <rest.KanjiListScreen />
    {:else if router.current === "answer"}
      <rest.KanjiAnswerScreen />
    {:else if router.current === "grading"}
      <rest.KanjiGradingScreen />
    {:else if router.current === "result"}
      <rest.KanjiResultScreen />
    {:else if router.current === "settings"}
      <rest.SettingsScreen />
    {:else if router.current === "trial"}
      <rest.TrialScreen />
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
