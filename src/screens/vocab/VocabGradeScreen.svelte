<script lang="ts">
  import { btn } from "../../components/buttons";
  import { shouldIgnoreKey } from "../../components/keys";
  import InkView from "../../handwriting/InkView.svelte";
  import { ENGLISH_ASPECT } from "../../handwriting/guides";
  import { router } from "../../state/router.svelte";
  import { vocabWords } from "../../state/vocab/words.svelte";
  import { vocabWrite } from "../../state/vocab/write.svelte";
  import Meaning from "./Meaning.svelte";
  import Sentence from "./Sentence.svelte";

  /** 英単語の自己採点（仕様書 13.4）: 意味、正しいつづり、自分の手書き、例文 */
  const quiz = $derived(vocabWrite.quiz);
  const index = $derived(quiz?.index ?? 0);
  const total = $derived(quiz?.questionIds.length ?? 0);
  const word = $derived(
    quiz ? vocabWords.get(quiz.questionIds[index] ?? "") : undefined,
  );
  const current = $derived(quiz?.grades[index] ?? null);
  let saving = $state(false);
  let error = $state("");
  let box = $state({ w: 0, h: 0 });
  const inkWidth = $derived(
    Math.max(200, Math.min(box.w, (box.h * 0.9) / ENGLISH_ASPECT, 900)),
  );

  $effect(() => {
    if (vocabWrite.route !== "en/grade") router.go(vocabWrite.route, true);
  });

  function mark(correct: boolean) {
    vocabWrite.grade(index, correct);
    const grades = vocabWrite.quiz?.grades ?? [];
    for (let k = 1; k <= total; k++) {
      const j = (index + k) % total;
      if (grades[j] === null) {
        vocabWrite.goTo(j);
        return;
      }
    }
  }

  async function confirmAll() {
    saving = true;
    error = "";
    try {
      if (await vocabWrite.confirm()) router.go("en/result");
    } catch (e) {
      error = `保存できませんでした: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      saving = false;
    }
  }

  function onKey(e: KeyboardEvent) {
    if (shouldIgnoreKey(e)) return;
    if (e.key === "o" || e.key === "1") mark(true);
    else if (e.key === "x" || e.key === "2") mark(false);
    else if (e.key === "ArrowRight") vocabWrite.goTo(index + 1);
    else if (e.key === "ArrowLeft") vocabWrite.goTo(index - 1);
  }
</script>

<svelte:window onkeydown={onKey} />

{#if quiz && word}
  <div
    class="mx-auto flex h-dvh max-w-5xl flex-col gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
  >
    <header class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-3">
        <h1 class="text-lg font-bold">自己採点</h1>
        <span class="text-lg" data-testid="progress">{index + 1} / {total}</span
        >
      </div>
      <nav class="flex flex-wrap gap-1" aria-label="問題の一覧">
        {#each quiz.grades as g, i (i)}
          <button
            class="size-9 rounded-full border text-sm {i === index
              ? 'ring-2 ring-stone-900'
              : ''} {g === true
              ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
              : g === false
                ? 'border-red-600 bg-red-50 text-red-700'
                : 'border-stone-300 bg-white'}"
            aria-label="{i + 1}問目{g === true
              ? '（○）'
              : g === false
                ? '（×）'
                : ''}"
            onclick={() => vocabWrite.goTo(i)}
            >{g === true ? "○" : g === false ? "×" : i + 1}</button
          >
        {/each}
      </nav>
    </header>

    <div class="rounded-2xl bg-white p-4">
      <p class="text-xs text-stone-500">意味</p>
      <p class="text-xl font-bold"><Meaning ja={word.ja} /></p>
      <p class="mt-2 text-xs text-stone-500">正しいつづり</p>
      <p
        class="text-5xl font-bold break-all"
        lang="en"
        data-testid="correct-word"
      >
        {word.en}
      </p>
    </div>

    <div
      class="flex min-h-0 flex-1 flex-col items-center justify-center"
      bind:clientWidth={box.w}
      bind:clientHeight={box.h}
    >
      {#if vocabWrite.methods[index] === "type"}
        <p class="text-xs text-stone-500">
          自分の答え（キーボード。自動で○×を付けました。違っていたら付け直せます）
        </p>
        <p
          class="min-h-16 w-full max-w-3xl rounded-xl border-2 border-stone-300 bg-white px-4 py-2 text-center text-4xl break-all"
          lang="en"
          data-testid="typed-answer"
        >
          {vocabWrite.typed[index] || "（未記入）"}
        </p>
      {:else}
        <p class="text-xs text-stone-500">自分の手書き</p>
        <InkView
          ops={vocabWrite.inks[index] ?? []}
          size={inkWidth}
          aspect={ENGLISH_ASPECT}
          guide="english"
        />
      {/if}
    </div>

    <Sentence {word} class="rounded-2xl bg-white p-3" />

    <footer
      class="flex flex-wrap items-center justify-between gap-3 pb-[env(safe-area-inset-bottom)]"
    >
      <button
        class={btn.small}
        disabled={index === 0}
        onclick={() => vocabWrite.goTo(index - 1)}>前へ</button
      >
      <div class="flex gap-3">
        <button
          class="min-h-14 min-w-24 rounded-2xl border-2 text-3xl font-bold {current ===
          true
            ? 'border-emerald-700 bg-emerald-600 text-white'
            : 'border-emerald-600 bg-white text-emerald-700'}"
          aria-pressed={current === true}
          aria-label="正解（○）"
          onclick={() => mark(true)}>○</button
        >
        <button
          class="min-h-14 min-w-24 rounded-2xl border-2 text-3xl font-bold {current ===
          false
            ? 'border-red-700 bg-red-600 text-white'
            : 'border-red-600 bg-white text-red-700'}"
          aria-pressed={current === false}
          aria-label="不正解（×）"
          onclick={() => mark(false)}>×</button
        >
      </div>
      <button
        class={btn.small}
        disabled={index === total - 1}
        onclick={() => vocabWrite.goTo(index + 1)}>次へ</button
      >
      <div class="flex w-full justify-end">
        <button
          class={btn.primary}
          disabled={!vocabWrite.canConfirm || saving}
          onclick={confirmAll}
        >
          採点を確定
        </button>
      </div>
      {#if error}<p class="w-full text-red-700" role="alert">{error}</p>{/if}
    </footer>
  </div>
{/if}
