import { whenAtHome } from "./data-updates";

/** ログインが切れていて、ログイン画面へ移るところ（読み込みの状態は変えずに終わる） */
export class LoginRedirect extends Error {
  constructor() {
    super("ログイン画面へ移ります");
  }
}

/** Service Worker が問題データを入れるキャッシュの名前（vite.config.ts と同じ） */
const CACHE_NAME = "questions";

declare global {
  interface Window {
    /** index.html が、プログラムの読み込みを待たずに始めた取得（パス → 応答） */
    __early?: Record<string, Promise<Response> | undefined>;
  }
}

function request(path: string): Promise<Response> {
  const early = window.__early?.[path];
  if (early) {
    delete window.__early?.[path];
    return early;
  }
  return fetch(path, { credentials: "same-origin", cache: "no-cache" });
}

async function fetchText(path: string): Promise<string> {
  const res = await request(path);
  if (res.status === 401) throw new LoginRedirect();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** 前に開いたときのデータ。なければ null */
async function readSaved(path: string): Promise<string | null> {
  try {
    if (!("caches" in window)) return null;
    const res = await caches.match(path, { cacheName: CACHE_NAME });
    return res ? await res.text() : null;
  } catch {
    return null;
  }
}

function goToLogin() {
  location.href = `/login?next=${encodeURIComponent(location.pathname + location.hash)}`;
}

/**
 * ログインで守った /data/ のデータを読む（仕様書 8章）。
 * 端末に保存したものがあればすぐ返し、裏で新しいものを取る。中身が変わっていたら onUpdate に渡す
 * （トップかホームにいるとき。data-updates.ts）。保存したものがなければ、取れるまで待つ。
 * ログインが切れていたら（401）、今の画面に戻れるようにしてログイン画面へ移る。
 */
export async function fetchData(
  path: string,
  onUpdate: (raw: unknown) => void,
): Promise<unknown> {
  const latest = fetchText(path);
  latest.catch(() => {}); // 保存したものを読む間に失敗しても、下で扱う
  const saved = await readSaved(path);
  if (saved !== null) {
    try {
      const raw: unknown = JSON.parse(saved);
      void refresh(latest, saved, onUpdate);
      return raw;
    } catch {
      // 保存したものが壊れている。新しいものを待つ
    }
  }
  try {
    return JSON.parse(await latest);
  } catch (e) {
    if (e instanceof LoginRedirect) goToLogin();
    throw e;
  }
}

async function refresh(
  latest: Promise<string>,
  saved: string,
  onUpdate: (raw: unknown) => void,
) {
  try {
    const text = await latest;
    if (text === saved) return;
    const raw: unknown = JSON.parse(text);
    whenAtHome(() => onUpdate(raw));
  } catch (e) {
    // 電波がないときなどは、保存したもので続ける
    if (e instanceof LoginRedirect) whenAtHome(goToLogin);
  }
}
