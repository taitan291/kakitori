/** ログインが切れていて、ログイン画面へ移るところ（読み込みの状態は変えずに終わる） */
export class LoginRedirect extends Error {
  constructor() {
    super("ログイン画面へ移ります");
  }
}

/**
 * ログインで守った /data/ のデータを読む（仕様書 8章）。キャッシュより新しいものを優先する。
 * ログインが切れていたら（401）、今の画面に戻れるようにしてログイン画面へ移り、LoginRedirect を投げる。
 */
export async function fetchData(path: string): Promise<unknown> {
  const res = await fetch(path, {
    credentials: "same-origin",
    cache: "no-cache",
  });
  if (res.status === 401) {
    location.href = `/login?next=${encodeURIComponent(location.pathname + location.hash)}`;
    throw new LoginRedirect();
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
