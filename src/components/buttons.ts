/** ボタンの見た目（指で押しやすい 44px 以上。仕様書 3.4） */
export const btn = {
  primary:
    "inline-flex min-h-12 items-center justify-center transition-colors rounded-xl bg-stone-900 px-5 text-lg font-bold text-white disabled:opacity-40",
  secondary:
    "inline-flex min-h-12 items-center justify-center transition-colors rounded-xl border border-stone-300 bg-white px-5 text-lg text-stone-800 disabled:opacity-40",
  danger:
    "inline-flex min-h-12 items-center justify-center transition-colors rounded-xl bg-red-700 px-5 text-lg font-bold text-white disabled:opacity-40",
  small:
    "inline-flex min-h-11 min-w-11 items-center justify-center transition-colors rounded-lg border border-stone-300 bg-white px-3 text-base disabled:opacity-40",
};

/** 白いカードの枠（ホームの案内・設定の区切り・統計の数字など。漢字・英単語で共通） */
export const card = "rounded-2xl border border-stone-200 bg-white p-4";

/** 見出しの「‹ 戻る」のリンク（左にアイコン。漢字・英単語・設定で共通） */
export const backLink =
  "inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white pr-3 pl-1 text-base text-stone-700";

/** 切り替えのボタン（btn.small）が押されているとき（一覧の「隠す」など） */
export const pressed = "border-stone-900 bg-stone-900 text-white";
