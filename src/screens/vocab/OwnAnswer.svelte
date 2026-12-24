<script lang="ts">
  import InkView from "../../handwriting/InkView.svelte";
  import { ENGLISH_ASPECT } from "../../handwriting/guides";
  import { vocabQuiz } from "../../state/vocab/quiz.svelte";

  /**
   * 採点で見せる自分の答え（1問ずつの画面で答えた分。紙面は SheetCrop）。
   * キーボードなら打った答え、手書きなら横長の手書き。width は手書きの表示の幅
   */
  let { index, width }: { index: number; width: number } = $props();

  const kind = $derived(vocabQuiz.kindAt(index));
  const graded = $derived(vocabQuiz.quiz?.grades[index] ?? null);
</script>

{#if vocabQuiz.methods[index] === "type"}
  <p class="text-xs text-stone-500">
    {#if graded === null}
      自分の答え（キーボード。自動では判定できなかったので、○×を付けてください）
    {:else if graded === false && vocabQuiz.isTriangleAt(index)}
      自分の答え（キーボード。先頭が大文字でないので△です。×と同じ数え方をします）
    {:else}
      自分の答え（キーボード。自動で○×を付けました。違っていたら付け直せます）
    {/if}
  </p>
  <p
    class="min-h-16 w-full max-w-3xl rounded-xl border-2 border-stone-300 bg-white px-4 py-2 text-center text-4xl break-all"
    lang={kind === "tmean" ? "ja" : "en"}
    data-testid="typed-answer"
  >
    {vocabQuiz.typed[index] || "（未記入）"}
  </p>
{:else}
  <p class="text-xs text-stone-500">自分の手書き</p>
  <InkView
    ops={vocabQuiz.inks[index] ?? []}
    size={width}
    aspect={ENGLISH_ASPECT}
    guide={kind === "tmean" ? null : "english"}
  />
{/if}
