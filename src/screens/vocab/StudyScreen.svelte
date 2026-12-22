<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { btn } from "../../components/buttons";
  import { flipOnChange, slideOnChange } from "../../components/motion";
  import QuizNav from "../../components/QuizNav.svelte";
  import QuizTop from "../../components/QuizTop.svelte";
  import { MODE_INFO } from "../../domain/vocab/modes";
  import { router } from "../../state/router.svelte";
  import { vocabStudy as st } from "../../state/vocab/study.svelte";
  import Meaning from "./Meaning.svelte";
  import Sentence from "./Sentence.svelte";

  /** 4択・フラッシュカードのモード（岩英語と同じ動き。仕様書 13.3）。前の形のタイピング・穴埋めもここで動く */
  const w = $derived(st.current);
  const mode = $derived(st.mode);
  const total = $derived(st.queue.length);
  const done = $derived(st.index + (st.answered ? 1 : 0));
  /** 4択で「分からない」を押した */
  const gaveUp = $derived(st.answered && st.picked === null);
  let input: HTMLInputElement | undefined = $state();
  let feedback: HTMLElement | undefined = $state();

  $effect(() => {
    // 回がない（再読み込みしたなど）ときは英単語のホームへ
    if (!st.session) router.go("en", true);
  });

  // タイピング・穴埋めは、問題が変わるたびに入力欄にカーソルを置く
  $effect(() => {
    void st.index;
    if ((mode === "type" || mode === "fill") && !st.answered)
      void tick().then(() => input?.focus());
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
    } else if (mode === "type" || mode === "fill") {
      if (k === "Enter") {
        if (onBtn) return;
        e.preventDefault();
        if (e.repeat) return;
        if (st.answered) next();
        else void st.check();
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

    <!-- まわりの余白まで広げて、はずむ動きが端で切れないようにする -->
    <div
      class="-mx-3 -my-1.5 flex min-h-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto px-3 py-1.5"
      use:slideOnChange={st.index}
    >
      {#if mode === "flash"}
        <button
          class="{card} min-h-56 text-left"
          aria-label="カードをめくる"
          disabled={st.answered}
          use:flipOnChange={{ card: st.index, flipped: st.flipped }}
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
            class="animate-rise rounded-xl bg-red-50 p-3 text-lg font-bold text-red-800"
            role="status"
            data-testid="feedback"
          >
            分からない（まだ覚えていない）
          </p>
        {/if}
      {:else if mode === "type" || mode === "fill"}
        <div class={card}>
          {#if mode === "type"}
            <p class={label}>日本語の意味</p>
            <p class="text-2xl font-bold"><Meaning ja={w.ja} /></p>
          {:else}
            <p class={label}>空欄に入る英単語を入力</p>
            <Sentence word={w} show={st.answered ? "mark" : "blank"} />
            <p class="mt-2 text-sm">
              <span class={label}>意味 </span><Meaning ja={w.ja} />
            </p>
          {/if}
        </div>
        <input
          bind:this={input}
          bind:value={st.typed}
          type="text"
          lang="en"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          enterkeyhint="done"
          placeholder="英単語を入力"
          aria-label="英単語"
          readonly={st.answered}
          class="min-h-14 rounded-xl border-2 px-4 text-2xl {st.answered
            ? st.typedOk
              ? 'border-emerald-600 bg-emerald-50'
              : 'border-red-600 bg-red-50'
            : 'border-stone-900 bg-white'}"
        />
        {#if st.answered}
          <p
            bind:this={feedback}
            class="animate-rise rounded-xl p-3 text-lg font-bold {st.typedOk
              ? 'bg-emerald-50 text-emerald-800'
              : 'bg-red-50 text-red-800'}"
            role="status"
            data-testid="feedback"
          >
            {#if st.typedOk}正解！{:else}不正解 正解は <span lang="en"
                >{st.expected()}</span
              >{/if}
          </p>
          {#if mode === "fill" && !st.typedOk && st.typed
              .trim()
              .toLowerCase() === w.en.toLowerCase() && st
              .expected()
              .toLowerCase() !== w.en.toLowerCase()}
            <p class="text-sm text-stone-600">
              原形ではなく、文中の形で入力します。
            </p>
          {/if}
          {#if mode === "type"}
            <Sentence word={w} class={card} />
          {/if}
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
          <!-- 問題ごとに作り直す（同じ語が次の選択肢にもあると、前の正解の色が残って見えるため） -->
          {#each st.choices as c, k (`${st.index}-${c.n}`)}
            {@const right = c.n === w.n}
            <button
              class="flex min-h-14 press items-center gap-3 rounded-xl border-2 px-4 py-2 text-left text-lg {st.answered
                ? right
                  ? 'animate-correct border-emerald-600 bg-emerald-50'
                  : st.picked === k
                    ? 'animate-shake border-red-600 bg-red-50'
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
            class="animate-rise rounded-xl p-3 text-lg font-bold {ok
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
            <div class="{card} animate-rise">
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
    {:else if mode === "type" || mode === "fill"}
      <QuizNav
        ondontknow={() => st.giveUp()}
        main={{ label: "答える", onclick: () => st.check() }}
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
