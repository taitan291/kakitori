<script lang="ts">
  import { btn } from "./buttons";

  /** 採点前の回があるときの「再開 / 破棄」（漢字・英単語のホーム。仕様書 4.4、13.4） */
  interface Props {
    /** 例: "途中の回（10 問）があります。" */
    text: string;
    onresume: () => void;
    ondiscard: () => void;
  }
  let { text, onresume, ondiscard }: Props = $props();
</script>

<div class="rounded-2xl border border-sky-300 bg-sky-50 p-4" role="status">
  <p class="mb-2">{text}</p>
  <div class="flex gap-2">
    <button class={btn.primary} onclick={onresume}>続きから再開する</button>
    <button class={btn.secondary} onclick={ondiscard}>破棄する</button>
  </div>
</div>
