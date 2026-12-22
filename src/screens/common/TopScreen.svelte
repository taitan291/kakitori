<script lang="ts">
  import ScreenHeader from "../../components/ScreenHeader.svelte";
  import UpdateBanner from "../../components/UpdateBanner.svelte";
</script>

<!-- トップ: 漢字か英単語かを選ぶ（仕様書 2章、13.1） -->
<div
  class="mx-auto max-w-2xl space-y-6 p-4 pt-[max(1rem,env(safe-area-inset-top))]"
>
  <ScreenHeader title="書き取りの勉強" large settings />

  <UpdateBanner />

  <nav class="grid gap-4 sm:grid-cols-2" aria-label="勉強するもの">
    <a
      href="#/kanji"
      class="flex min-h-40 flex-col items-center justify-center gap-2 rounded-3xl border-2 border-stone-900 bg-white p-6 shadow-[4px_4px_0_#1c1917] transition-[translate,box-shadow] duration-100 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
    >
      <span class="font-serif text-6xl font-bold" aria-hidden="true">漢</span>
      <span class="text-2xl font-bold">漢字</span>
      <span class="text-sm text-stone-500">国語の漢字の書き取り</span>
    </a>
    <a
      href="#/en"
      class="flex min-h-40 flex-col items-center justify-center gap-2 rounded-3xl border-2 border-stone-900 bg-white p-6 shadow-[4px_4px_0_#1c1917] transition-[translate,box-shadow] duration-100 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
    >
      <span class="text-6xl font-bold" aria-hidden="true">Aa</span>
      <span class="text-2xl font-bold">英単語</span>
      <span class="text-sm text-stone-500">COCET英単語のテストと練習</span>
    </a>
  </nav>
</div>
