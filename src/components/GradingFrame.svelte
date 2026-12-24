<script lang="ts">
  import { errorText } from "../domain/format";
  import type { Snippet } from "svelte";
  import type {
    BaseDraft,
    HandwrittenQuiz,
  } from "../state/handwritten-quiz.svelte";
  import { btn } from "./buttons";
  import { shouldIgnoreKey } from "./keys";

  /**
   * 自己採点の枠（漢字・英単語で共通。仕様書 4.1、13.4）。
   * 上に何問目かと○×の一覧、下に 前へ・○・×・次へ・採点を確定。
   * 真ん中（正しい答えと自分の手書き）は各画面が children で渡す。
   * キー: o / 1 = ○、x / 2 = ×、← → で前後（step・peek では ↑ ↓ も）。Enter は ○× を付けた問題で次へ・確定（enter() を参照）。
   * step のときは、1問ずつ採点する回の答え合わせ（解答の途中）。まだ答えていない先の問題には進めず、
   * 全問に ○× が付いたら「結果を見る」で確定する。
   * peek のときは、まとめて採点する回の解答中に「分からない」を押した問題の答えを見せる（○× はもう×で決まり）。
   * 先頭の大文字のミス（quiz.isTriangleAt）は × の代わりに △ と見せる。数え方は×と同じ。
   * 「分からない」を押した問題は、どの場合も ○× を付け直せない。
   */
  interface Props {
    quiz: HandwrittenQuiz<BaseDraft>;
    /** 採点を確定して記録したあと（結果画面へ進む） */
    onconfirmed: () => void;
    /** 1問ずつ採点する回の答え合わせとして出す */
    step?: boolean;
    /** まとめて採点する回の解答中に、「分からない」を押した問題の答えを見せる */
    peek?: boolean;
    /** peek の最後の問題で「採点へ進む」を押したとき */
    onfinish?: () => void;
    /** 中断のボタンを押したとき（step・peek のときだけ出す） */
    onquit?: () => void;
    /** 一番外の枠に足すクラス（幅の上限など） */
    class?: string;
    children: Snippet;
  }
  let {
    quiz,
    onconfirmed,
    step = false,
    peek = false,
    onfinish,
    onquit,
    class: cls = "",
    children,
  }: Props = $props();

  const shown = $derived(quiz.quiz);
  const index = $derived(shown?.index ?? 0);
  const total = $derived(shown?.questionIds.length ?? 0);
  const current = $derived(shown?.grades[index] ?? null);
  // 「分からない」を押した問題（×で決まり、付け直せない）
  const locked = $derived(quiz.gaveUpAt(index));
  // × の代わりに △ と見せる問題か
  const triangle = $derived(quiz.isTriangleAt(index));
  // step のとき、行ける一番先の問題（まだ ○× のない最初の問題）
  const reach = $derived.by(() => {
    if (!step || peek || !shown) return total - 1;
    const i = shown.grades.findIndex((g) => g === null);
    return i === -1 ? total - 1 : i;
  });
  const canFinish = $derived(step ? quiz.allGraded : quiz.canConfirm);
  let saving = $state(false);
  let error = $state("");

  function mark(correct: boolean) {
    if (locked) return;
    quiz.grade(index, correct);
    // 未採点の次の問題へ進む
    const grades = quiz.quiz?.grades ?? [];
    for (let k = 1; k <= total; k++) {
      const j = (index + k) % total;
      if (grades[j] === null) {
        quiz.goTo(j);
        return;
      }
    }
  }

  async function confirmAll() {
    saving = true;
    error = "";
    try {
      if (await (step ? quiz.confirmEach() : quiz.confirm())) onconfirmed();
    } catch (e) {
      error = `保存できませんでした: ${errorText(e)}`;
    } finally {
      saving = false;
    }
  }

  function onKey(e: KeyboardEvent) {
    if (shouldIgnoreKey(e)) return;
    if (e.key === "o" || e.key === "1") mark(true);
    else if (e.key === "x" || e.key === "2") mark(false);
    else if (e.key === "ArrowRight") quiz.goTo(index + 1);
    else if (e.key === "ArrowLeft") quiz.goTo(index - 1);
    // 解答の途中では、入力欄と同じ ↑↓ でも前後へ（続けて押して戻れるように）
    else if ((step || peek) && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      quiz.goTo(index + (e.key === "ArrowUp" ? -1 : 1));
    } else if (e.key === "Enter") {
      // ボタンにフォーカスがあっても、Enter は「進む」にする（2026-12-08 ユーザー要望）
      e.preventDefault();
      enter();
    }
  }

  /**
   * Enter: ○× を付けた問題で押す。1問ずつ採点は次の問題へ（最後なら結果を見る）。
   * まとめて採点は、全部付いていれば確定、まだなら次の問題へ
   */
  function enter() {
    if (peek) {
      if (index < total - 1) quiz.goTo(index + 1);
      else onfinish?.();
      return;
    }
    if (current === null || saving) return;
    const hasNext = index < reach;
    if (step ? !hasNext && canFinish : canFinish) void confirmAll();
    else if (hasNext) quiz.goTo(index + 1);
  }
</script>

<svelte:window onkeydown={onKey} />

{#if shown}
  <div
    class="flex h-dvh flex-col gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] {cls}"
  >
    <header class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-3">
        {#if (step || peek) && onquit}
          <button class={btn.small} onclick={onquit}>中断</button>
        {/if}
        <h1 class="text-lg font-bold">
          {peek ? "答え" : step ? "答え合わせ" : "自己採点"}
        </h1>
        <span class="text-lg" data-testid="progress">{index + 1} / {total}</span
        >
      </div>
      <nav class="flex flex-wrap gap-1" aria-label="問題の一覧">
        {#each shown.grades as g, i (i)}
          {@const tri = g === false && quiz.isTriangleAt(i)}
          <button
            class="size-9 rounded-full border text-sm disabled:opacity-40 {i ===
            index
              ? 'ring-2 ring-stone-900'
              : ''} {g === true
              ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
              : tri
                ? 'border-amber-600 bg-amber-50 text-amber-800'
                : g === false
                  ? 'border-red-600 bg-red-50 text-red-700'
                  : 'border-stone-300 bg-white'}"
            aria-label="{i + 1}問目{g === true
              ? '（○）'
              : tri
                ? '（△）'
                : g === false
                  ? '（×）'
                  : ''}"
            disabled={i > reach}
            onclick={() => quiz.goTo(i)}
            >{g === true ? "○" : tri ? "△" : g === false ? "×" : i + 1}</button
          >
        {/each}
      </nav>
    </header>

    {@render children()}

    <footer
      class="flex flex-wrap items-center justify-between gap-3 pb-[env(safe-area-inset-bottom)]"
    >
      <button
        class={btn.small}
        disabled={index === 0}
        onclick={() => quiz.goTo(index - 1)}>前へ</button
      >
      {#if locked}
        <p
          class="flex min-h-14 items-center gap-2 rounded-2xl border-2 border-red-600 bg-red-50 px-4 text-lg font-bold text-red-700"
          data-testid="gave-up"
        >
          <span class="text-3xl" aria-hidden="true">×</span>分からない
        </p>
      {:else}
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
              ? triangle
                ? 'border-amber-800 bg-amber-700 text-white'
                : 'border-red-700 bg-red-600 text-white'
              : triangle
                ? 'border-amber-700 bg-white text-amber-800'
                : 'border-red-600 bg-white text-red-700'}"
            aria-pressed={current === false}
            aria-label={triangle ? "不正解（△）" : "不正解（×）"}
            onclick={() => mark(false)}>{triangle ? "△" : "×"}</button
          >
        </div>
      {/if}
      <!-- peek は下の「次の問題」で進むので出さない -->
      <button
        class="{btn.small} {peek ? 'invisible' : ''}"
        disabled={index >= reach}
        onclick={() => quiz.goTo(index + 1)}>次へ</button
      >
      <div class="flex w-full justify-end short:w-auto">
        {#if peek}
          {#if index < total - 1}
            <button class={btn.primary} onclick={() => quiz.goTo(index + 1)}
              >次の問題</button
            >
          {:else}
            <button class={btn.primary} onclick={() => onfinish?.()}
              >採点へ進む</button
            >
          {/if}
        {:else}
          <button
            class={btn.primary}
            disabled={!canFinish || saving}
            onclick={confirmAll}
          >
            {step ? "結果を見る" : "採点を確定"}
          </button>
        {/if}
      </div>
      {#if error || quiz.saveError}<p
          class="w-full text-sm text-red-700"
          role="alert"
        >
          {error || `保存できませんでした: ${quiz.saveError}`}
        </p>{/if}
    </footer>
  </div>
{/if}
