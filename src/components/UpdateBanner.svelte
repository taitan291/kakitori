<script lang="ts">
  import { pwa } from "../state/pwa.svelte";
  import { btn } from "./buttons";
</script>

<!-- 新しい版があるときの案内（トップ・漢字と英単語のホーム） -->
{#if pwa.needRefresh}
  <div
    class="flex animate-rise flex-wrap items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4"
    role="status"
  >
    <p>新しい版があります。</p>
    <button class={btn.secondary} onclick={() => pwa.applyUpdate()}
      >更新する</button
    >
  </div>
{/if}
