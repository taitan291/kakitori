<script lang="ts">
  import { formatBlanks } from "../domain/format";
  import type {
    BaseDraft,
    HandwrittenQuiz,
  } from "../state/handwritten-quiz.svelte";
  import { router, type Route } from "../state/router.svelte";
  import { btn } from "./buttons";
  import Dialog from "./Dialog.svelte";

  /** 手書きの回を解く画面の確認: 「書いていない問題があります」と「中断しますか？」（漢字・英単語で共通） */
  let {
    quiz,
    home,
    grading,
  }: {
    quiz: HandwrittenQuiz<BaseDraft>;
    /** 中断・破棄したあとの画面 */
    home: Route;
    /** 採点の画面 */
    grading: Route;
  } = $props();

  let blankList = $state<number[]>([]);
  let confirmBlank = $state(false);
  let confirmQuit = $state(false);
  const total = $derived(quiz.quiz?.questionIds.length ?? 0);

  /** 中断してよいかを聞く */
  export function askQuit() {
    confirmQuit = true;
  }

  /** 採点へ進む。書いていない問題があれば先に聞く */
  export async function toGrading(force = false) {
    const blanks = quiz.blanks();
    if (blanks.length && !force) {
      blankList = blanks;
      confirmBlank = true;
      return;
    }
    confirmBlank = false;
    await quiz.finish();
    router.go(grading);
  }

  async function leave(how: "discard" | "suspend") {
    confirmQuit = false;
    await quiz[how]();
    router.go(home);
  }
</script>

<Dialog
  open={confirmBlank}
  title="書いていない問題があります"
  onclose={() => (confirmBlank = false)}
>
  {formatBlanks(blankList, total)}このまま採点に進みますか？
  {#snippet actions()}
    <button
      class={btn.secondary}
      onclick={() => {
        confirmBlank = false;
        quiz.goTo(blankList[0] ?? 0);
      }}>戻って書く</button
    >
    <button class={btn.primary} onclick={() => toGrading(true)}
      >採点へ進む</button
    >
  {/snippet}
</Dialog>

<Dialog
  open={confirmQuit}
  title="中断しますか？"
  onclose={() => (confirmQuit = false)}
>
  書いた内容は保存してあり、続きから再開できます。破棄すると統計に残りません。
  {#snippet actions()}
    <button class={btn.secondary} onclick={() => (confirmQuit = false)}
      >続ける</button
    >
    <button class={btn.danger} onclick={() => leave("discard")}>破棄する</button
    >
    <button class={btn.primary} onclick={() => leave("suspend")}
      >あとで再開</button
    >
  {/snippet}
</Dialog>
