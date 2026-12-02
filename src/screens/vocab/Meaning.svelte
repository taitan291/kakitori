<script lang="ts">
  import { splitMeaning } from "../../domain/vocab/words";

  /** 品詞つきの訳。【名】などを小さな札にして出す */
  let { ja, class: cls = "" }: { ja: string; class?: string } = $props();
  const parts = $derived(splitMeaning(ja));
</script>

<span class={cls}
  >{#each parts as p, i (i)}{#if p.pos !== null}<span
        class="mx-0.5 inline-block rounded border border-stone-400 px-1 align-[0.1em] text-[0.75em] leading-tight font-bold text-stone-600"
        >{p.pos}</span
      >{:else}{p.text}{/if}{/each}</span
>
