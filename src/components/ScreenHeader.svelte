<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "./Icon.svelte";
  import { backLink } from "./buttons";

  /**
   * 画面の見出し（漢字・英単語・設定で共通）。左に戻る先と題、右に設定へのリンク。
   * children は題の横に出すもの（テストの印・件数など）、actions は右に出す操作。
   */
  interface Props {
    title: string;
    /** 戻る先（#/kanji など）。なければ出さない */
    back?: string;
    backLabel?: string;
    /** ホーム・トップの大きい題にする */
    large?: boolean;
    /** 右に「設定」へのリンクを出す */
    settings?: boolean;
    children?: Snippet;
    /** 右に出す操作（「設定」の代わりや横に） */
    actions?: Snippet;
  }
  let {
    title,
    back,
    backLabel = "戻る",
    large = false,
    settings = false,
    children,
    actions,
  }: Props = $props();
</script>

<header class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
  <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
    {#if back}<a href={back} class={backLink}
        ><Icon name="prev" class="size-5" />{backLabel}</a
      >{/if}
    <h1 class="font-bold {large ? 'text-2xl' : 'text-xl'}">{title}</h1>
    {@render children?.()}
  </div>
  {@render actions?.()}
  {#if settings}<a
      href="#/settings"
      class="inline-flex size-11 items-center justify-center rounded-lg text-stone-600"
      aria-label="設定"
      title="設定"><Icon name="settings" class="size-7" /></a
    >{/if}
</header>
