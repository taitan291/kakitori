<script lang="ts">
  import { contextHits } from "../../domain/vocab/meaning";
  import { sentenceParts, type Word } from "../../domain/vocab/words";

  /**
   * 例文。show: "mark" は対象の語を強調、"bold" は太字＋下線（小テストの C と同じ）、
   * "blank" は空欄、"plain" はそのまま。
   * withJa なら和訳も出す。markJa なら和訳の中の、例文で使われている意味の場所を強調する。
   */
  let {
    word,
    show = "mark",
    withJa = true,
    markJa = false,
    class: cls = "",
  }: {
    word: Word;
    show?: "mark" | "bold" | "blank" | "plain";
    withJa?: boolean;
    markJa?: boolean;
    class?: string;
  } = $props();
  const parts = $derived(sentenceParts(word));
  const jaParts = $derived.by(() => {
    const ja = word.exja;
    const hits = markJa ? contextHits(word) : [];
    const out: { text: string; mark: boolean }[] = [];
    let pos = 0;
    for (const h of hits) {
      if (h.start > pos)
        out.push({ text: ja.slice(pos, h.start), mark: false });
      out.push({ text: ja.slice(h.start, h.start + h.length), mark: true });
      pos = h.start + h.length;
    }
    if (pos < ja.length) out.push({ text: ja.slice(pos), mark: false });
    return out;
  });
</script>

<div class={cls}>
  <p
    class="text-lg leading-relaxed break-words"
    lang="en"
    data-testid="sentence"
  >
    {#each parts as p, i (i)}{#if p.target && show === "mark"}<mark
          class="rounded bg-amber-200 px-0.5 font-bold text-stone-950"
          >{p.text}</mark
        >{:else if p.target && show === "bold"}<strong
          class="font-black underline decoration-2 underline-offset-4"
          data-testid="bold-word">{p.text}</strong
        >{:else if p.target && show === "blank"}<span
          class="mx-0.5 inline-block border-b-2 border-stone-800 align-baseline"
          style:min-width="{Math.max(2.4, p.text.length * 0.62)}em"
          aria-label="空欄">&nbsp;</span
        >{:else}{p.text}{/if}{/each}
  </p>
  {#if withJa}
    <p class="mt-1 text-sm leading-relaxed text-stone-600">
      {#each jaParts as p, i (i)}{#if p.mark}<mark
            class="rounded bg-amber-200 px-0.5 font-bold text-stone-950"
            data-testid="context-ja">{p.text}</mark
          >{:else}{p.text}{/if}{/each}
    </p>
  {/if}
</div>
