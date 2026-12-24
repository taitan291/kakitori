<script lang="ts">
  import Icon from "./Icon.svelte";
  import { btn } from "./buttons";

  /**
   * 出題中のいちばん下のボタン（漢字・英単語・練習で共通。2026-12-08 ユーザー要望「統一感」）。
   * 左から ‹ 前・？ 分からない・主のボタン（次 › など）。ないものは出さず、残りで幅を分ける。
   */
  interface Props {
    /** 前の問題へ。undefined なら出さない */
    onprev?: () => void;
    prevDisabled?: boolean;
    /** 分からない。undefined なら出さない */
    ondontknow?: () => void;
    dontKnowDisabled?: boolean;
    /** 主のボタン */
    main?: {
      label: string;
      /** 読み上げ名（見える文字と違うとき） */
      aria?: string;
      onclick: () => void;
      disabled?: boolean;
      /** 次へ進むボタン（右に › を付ける） */
      arrow?: boolean;
    };
  }
  let {
    onprev,
    prevDisabled = false,
    ondontknow,
    dontKnowDisabled = false,
    main,
  }: Props = $props();
  const cols = $derived(
    [onprev, ondontknow, main].filter((x) => x !== undefined).length,
  );
  // スマホでも1行に収める（横向きは幅の狭い列に置くので、文字の長さで幅を分ける）
  const nav =
    "gap-1 px-1! text-base! whitespace-nowrap sm:text-lg! short:flex-auto short:text-base!";
</script>

<div
  class="grid gap-2 short:flex"
  class:grid-cols-3={cols === 3}
  class:grid-cols-2={cols === 2}
  data-testid="quiz-nav"
>
  {#if onprev}
    <button
      class="{btn.secondary} {nav}"
      disabled={prevDisabled}
      aria-label="前の問題"
      onclick={onprev}><Icon name="prev" class="size-5" />前</button
    >
  {/if}
  {#if ondontknow}
    <button
      class="{btn.secondary} {nav}"
      disabled={dontKnowDisabled}
      onclick={ondontknow}
      data-testid="dont-know"
      ><Icon name="dontKnow" class="size-5 short:hidden" />分からない</button
    >
  {/if}
  {#if main}
    <button
      class="{btn.primary} {nav}"
      disabled={main.disabled}
      aria-label={main.aria}
      onclick={main.onclick}
      >{main.label}{#if main.arrow}<Icon
          name="next"
          class="size-5"
        />{/if}</button
    >
  {/if}
</div>
