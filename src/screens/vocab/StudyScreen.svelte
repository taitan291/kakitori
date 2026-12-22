<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { btn } from "../../components/buttons";
  import QuizNav from "../../components/QuizNav.svelte";
  import QuizTop from "../../components/QuizTop.svelte";
  import { MODE_INFO } from "../../domain/vocab/modes";
  import { router } from "../../state/router.svelte";
  import { vocabStudy as st } from "../../state/vocab/study.svelte";
  import Meaning from "./Meaning.svelte";
  import Sentence from "./Sentence.svelte";

  /** 4択・フラッシュカードのモード（岩英語と同じ動き。仕様書 13.3） */
  const w = $derived(st.current);
  const mode = $derived(st.mode);
  const total = $derived(st.queue.length);
  const done = $derived(st.index + (st.answered ? 1 : 0));
  /** 4択で「分からない」を押した */
  const gaveUp = $derived(st.answered && st.picked === null);
  let feedback: HTMLElement | undefined = $state();

  $effect(() => {
    // 回がない（再読み込みしたなど）ときは英単語のホームへ
    if (!st.session) router.go("en", true);
  });

  $effect(() => {
    if (st.answered)
      void tick().then(() => feedback?.scrollIntoView?.({ block: "nearest" }));
  });

  function next() {
    clearTimeout(autoNext);
    if (st.next()) router.go("en/result");
  }

  // 4択で正解したときは「次」を押さなくても少し待って次へ進む。×のときと最後の問題は止まる（2026-12-08 ユーザー要望「使いにくい」）
  const AUTO_NEXT_MS = 800;
  let autoNext: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(autoNext));
  async function pick(k: number) {
    await st.pick(k);
    const w = st.current;
    if (!st.answered || !w || st.choices[k]?.n !== w.n || st.isLast) return;
    const at = st.index;
    clearTimeout(autoNext);
    autoNext = setTimeout(() => {
      if (
        st.answered &&
        st.index === at &&
        !document.querySelector('[role="dialog"]')
      )
        next();
    }, AUTO_NEXT_MS);
  }

  async function flash(known: boolean) {
    await st.answerFlash(known);
    if (!st.session) router.go("en/result");
  }

  function quit() {
    st.quit();
    router.go("en");
  }

  function onKey(e: KeyboardEvent) {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('[role="dialog"]')) return;
    const onBtn = (e.target as HTMLElement | null)?.tagName === "BUTTON";
    const k = e.key;
    if (mode === "flash") {
      if (st.answered) {
        // 「分からない」のあと: Enter・Space・→ で次へ
        if ((k === "Enter" || k === " " || k === "ArrowRight") && !onBtn) {
          e.preventDefault();
          if (!e.repeat) next();
        }
      } else if (k === " " || k === "Enter") {
        if (onBtn) return;
        e.preventDefault();
        if (!e.repeat) st.flip();
      } else if (st.flipped && !e.repeat) {
        if (k === "ArrowLeft") {
          e.preventDefault();
          void flash(false);
        } else if (k === "ArrowRight") {
          e.preventDefault();
          void flash(true);
        }
      }
    } else if (!st.answered) {
      if (k >= "1" && k <= "4") {
        e.preventDefault();
        void pick(Number(k) - 1);
      } else if (k === "0" || k === "?") {
        e.preventDefault();
        void st.giveUp();
      }
    } else if ((k === "Enter" || k === " " || k === "ArrowRight") && !onBtn) {
      e.preventDefault();
      if (!e.repeat) next();
    }
  }

  const card = "rounded-2xl border-2 border-stone-900 bg-white p-5";
  const label = "text-xs font-bold tracking-wider text-stone-500";
</script>

<svelte:window onkeydown={onKey} />

{#if st.session && w && mode}
  <div
    class="mx-auto flex h-dvh max-w-2xl flex-col gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
  >
    <QuizTop
      onquit={quit}
      quitLabel="やめる"
      current={st.index + 1}
      {total}
      {done}
      sub={MODE_INFO[mode].title}
    />

    <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      {#if mode === "flash"}
        <button
          class="{card} min-h-56 text-left"
          aria-label="カードをめくる"
          disabled={st.answered}
          onclick={() => st.flip()}
        >
          {#if st.flipped}
            <p class="text-lg font-bold text-stone-500" lang="en">{w.en}</p>
            <p class="{label} mt-2">日本語訳</p>
            <p class="text-2xl font-bold"><Meaning ja={w.ja} /></p>
            <Sentence word={w} class="mt-4 rounded-xl bg-stone-50 p-3" />
          {:else}
            <p class={label}>英単語</p>
            <p
              class="py-8 text-center text-5xl font-black break-words"
              lang="en"
              data-testid="flash-word"
            >
              {w.en}
            </p>
            <p class="text-center text-sm text-stone-500">
              タップかスペースキーでめくる
            </p>
          {/if}
        </button>
        {#if st.answered}
          <p
            bind:this={feedback}
            class="rounded-xl bg-red-50 p-3 text-lg font-bold text-red-800"
            role="status"
            data-testid="feedback"
          >
            分からない（まだ覚えていない）
          </p>
        {/if}
      {:else}
        {@const meanChoices = mode === "ej" || mode === "smc"}
        <div class={card}>
          {#if mode === "ej"}
            <p class={label}>この英単語の意味は？</p>
            <p class="py-4 text-center text-4xl font-black" lang="en">{w.en}</p>
          {:else if mode === "je"}
            <p class={label}>この意味の英単語は？</p>
            <p class="text-2xl font-bold"><Meaning ja={w.ja} /></p>
          {:else if mode === "fmc" || mode === "fmcja"}
            <p class={label}>空欄に入る英単語は？</p>
            <Sentence
              word={w}
              show={st.answered ? "mark" : "blank"}
              withJa={st.answered || mode === "fmcja"}
            />
          {:else}
            <p class={label}>太字の単語の意味は？</p>
            <Sentence
              word={w}
              show={st.answered ? "mark" : "bold"}
              withJa={st.answered}
            />
          {/if}
        </div>
        <div class="grid gap-2" role="group" aria-label="選択肢">
          {#each st.choices as c, k (c.n)}
            {@const right = c.n === w.n}
            <button
              class="flex min-h-14 items-center gap-3 rounded-xl border-2 px-4 py-2 text-left text-lg {st.answered
                ? right
                  ? 'border-emerald-600 bg-emerald-50'
                  : st.picked === k
                    ? 'border-red-600 bg-red-50'
                    : 'border-stone-200 bg-white opacity-60'
                : 'border-stone-300 bg-white'}"
              disabled={st.answered}
              onclick={() => pick(k)}
            >
              <span
                class="flex size-7 shrink-0 items-center justify-center rounded-full border border-stone-400 text-sm"
                >{k + 1}</span
              >
              {#if meanChoices}<Meaning ja={c.ja} />{:else}<span lang="en"
                  >{c.en}</span
                >{/if}
            </button>
          {/each}
        </div>
        {#if st.answered}
          {@const ok = st.choices[st.picked ?? -1]?.n === w.n}
          <p
            bind:this={feedback}
            class="rounded-xl p-3 text-lg font-bold {ok
              ? 'bg-emerald-50 text-emerald-800'
              : 'bg-red-50 text-red-800'}"
            role="status"
            data-testid="feedback"
          >
            {#if ok}正解！{:else}{gaveUp ? "分からない" : "不正解"}
              <span class="ml-2 font-normal">正解は</span>
              {#if meanChoices}<Meaning ja={w.ja} />{:else}<span lang="en"
                  >{w.en}</span
                >{/if}{/if}
          </p>
          {#if mode === "ej" || mode === "je"}
            <div class={card}>
              {#if mode === "je"}<p class="text-2xl font-bold" lang="en">
                  {w.en}
                </p>{/if}
              <Sentence word={w} />
            </div>
          {/if}
        {/if}
      {/if}
    </div>

    <!-- いちばん下のボタン（漢字・英単語の書く問題と同じ場所。2026-12-08 ユーザー要望「統一感」） -->
    {#if mode === "flash" && st.flipped && !st.answered}
      <div class="grid grid-cols-2 gap-2">
        <button
          class="{btn.secondary} border-red-600 text-red-700"
          onclick={() => flash(false)}>まだ ←</button
        >
        <button
          class="{btn.secondary} border-emerald-600 text-emerald-700"
          onclick={() => flash(true)}>覚えた →</button
        >
      </div>
    {:else if st.answered}
      <QuizNav
        ondontknow={mode === "flash" ? undefined : () => {}}
        dontKnowDisabled
        main={st.isLast
          ? { label: "結果を見る", onclick: next }
          : { label: "次", aria: "次の問題", arrow: true, onclick: next }}
      />
    {:else if mode === "flash"}
      <QuizNav
        ondontknow={() => st.flashDontKnow()}
        main={{ label: "めくる", onclick: () => st.flip() }}
      />
    {:else}
      <QuizNav
        ondontknow={() => st.giveUp()}
        main={{
          label: "次",
          aria: "次の問題",
          arrow: true,
          onclick: next,
          disabled: true,
        }}
      />
    {/if}
    {#if st.saveError}
      <p class="text-red-700" role="alert">
        記録を保存できませんでした: {st.saveError}
      </p>
    {/if}
  </div>
{/if}
