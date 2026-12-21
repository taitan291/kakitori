<script lang="ts">
  import { btn, card } from "../../components/buttons";
</script>

<!-- ない画面のハッシュ（#/xxx）を開いたとき。ないパス（/xxx）は public/404.html（同じ見た目と文言） -->
<main
  class="flex min-h-dvh items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))]"
>
  <div class="{card} w-full max-w-sm p-6 text-center">
    <p
      class="font-serif text-6xl leading-none font-bold text-stone-300"
      aria-hidden="true"
    >
      404
    </p>
    <h1 class="my-3 text-xl font-bold">ページが見つかりません</h1>
    <p class="text-stone-600">
      このアドレスのページはありません。<br />記録は消えていません。
    </p>
    <a href="#/" class="{btn.primary} mt-5 w-full">トップへ</a>
  </div>
</main>
