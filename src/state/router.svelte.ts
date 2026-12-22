/** 小さなハッシュルーター（設計計画書 2章）。#/setup などを画面の名前に対応させる */
export const ROUTES = [
  // トップ（漢字か英単語かを選ぶ）。#/
  "top",
  // 漢字のホーム。#/kanji
  "home",
  "setup",
  "review",
  "practice",
  "answer",
  "grading",
  "result",
  "stats",
  "list",
  "settings",
  "trial",
  // 英単語（仕様書 13章）。#/en、#/en/list など
  "en",
  "en/list",
  "en/stats",
  "en/study",
  "en/write",
  "en/sheet",
  "en/grade",
  "en/result",
  // ない画面のハッシュ（古いブックマークや打ち間違い）。#/ 以外の知らない名前
  "notfound",
] as const;
export type Route = (typeof ROUTES)[number];

/** 英単語の画面か */
export const isVocabRoute = (r: Route) => r === "en" || r.startsWith("en/");

/** トップか、漢字・英単語のホームか */
export const isHomeRoute = (r: Route) =>
  r === "top" || r === "home" || r === "en";

export function parseRoute(hash: string): Route {
  const parts = hash
    .replace(/^#\/?/, "")
    .split("?")[0]!
    .split("/")
    .filter(Boolean);
  const [first = "", second] = parts;
  if (first === "" || first === "top") return "top";
  if (first === "kanji") return "home";
  const name = first === "en" && second ? `en/${second}` : first;
  return (ROUTES as readonly string[]).includes(name) && name !== "notfound"
    ? (name as Route)
    : "notfound";
}

export function routeHash(route: Route): string {
  if (route === "top") return "#/";
  if (route === "home") return "#/kanji";
  return `#/${route}`;
}

class Router {
  current = $state<Route>(
    parseRoute(typeof location === "undefined" ? "" : location.hash),
  );

  /** 直前の移動で、ブラウザが自分で画面を動かしたか（スワイプで戻るなど） */
  movedByBrowser = false;

  constructor() {
    if (typeof window !== "undefined") {
      // popstate は hashchange より先に届く
      window.addEventListener("popstate", (e) => {
        this.movedByBrowser = e.hasUAVisualTransition ?? false;
      });
      window.addEventListener(
        "hashchange",
        () => (this.current = parseRoute(location.hash)),
      );
    }
  }

  go(route: Route, replace = false) {
    this.movedByBrowser = false;
    const hash = routeHash(route);
    if (replace) history.replaceState(null, "", hash);
    else location.hash = hash;
    this.current = route;
  }
}

export const router = new Router();
