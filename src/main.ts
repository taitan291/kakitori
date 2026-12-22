import { mount } from "svelte";
// Noto Sans JP（Google Fonts）を同梱して使う。必要な文字の分だけ読み込まれる。
// ビルドのときに、このサイトに出る文字だけに減らしたもの（scripts/vite-assets.ts）
import "virtual:noto-sans-jp.css";
import "./app.css";
import App from "./App.svelte";
import { pwa } from "./state/pwa.svelte";

const target = document.getElementById("app");
if (!target) throw new Error("#app がありません");

// iPhone・iPad の Safari は、これがないと押している間の見た目（:active）が出ない
document.addEventListener("touchstart", () => {}, { passive: true });

pwa.register();

export default mount(App, { target });
