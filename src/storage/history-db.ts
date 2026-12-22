import { openDB, type DBSchema, type IDBPDatabase } from "idb";

/**
 * 学習の記録の IndexedDB（漢字・英単語で同じ形、別のデータベース。設計計画書 4.2 storage）。
 * 解答記録・回の記録・採点前の回（draft）を持つ。版を上げるときの変換もここに集める。
 */
interface HistoryDB<S, A, D> extends DBSchema {
  attempts: {
    key: string;
    value: A;
    indexes: { questionId: string; answeredAt: string };
  };
  sessions: { key: string; value: S };
  draft: { key: string; value: D };
}

const DB_VERSION = 1;
/** 採点前の回は同時に1つまで。いつも同じキーに入れる */
const DRAFT_KEY = "current";

/** sanitizeDraft は、読んだ採点前の回を検査する（壊れていれば null） */
export function historyDB<S, A, D>(
  name: string,
  sanitizeDraft: (value: unknown) => D | null,
) {
  type DB = IDBPDatabase<HistoryDB<S, A, D>>;
  let dbPromise: Promise<DB> | null = null;

  function get(): Promise<DB> {
    dbPromise ??= openDB<HistoryDB<S, A, D>>(name, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const attempts = db.createObjectStore("attempts", { keyPath: "id" });
          attempts.createIndex("questionId", "questionId");
          attempts.createIndex("answeredAt", "answeredAt");
          db.createObjectStore("sessions", { keyPath: "id" });
          db.createObjectStore("draft");
        }
      },
    });
    return dbPromise;
  }

  return {
    get,

    /** テスト用: 接続を閉じて作り直せるようにする */
    async reset() {
      if (dbPromise) (await dbPromise).close();
      dbPromise = null;
    },

    async load(): Promise<{ attempts: A[]; sessions: S[] }> {
      const db = await get();
      const [attempts, sessions] = await Promise.all([
        db.getAll("attempts"),
        db.getAll("sessions"),
      ]);
      return { attempts, sessions };
    },

    /** 記録を足す（id が同じものは置きかえる）。JSONの統合では、重複を呼ぶ側で除いておく */
    async add(sessions: readonly S[], attempts: readonly A[]): Promise<void> {
      const db = await get();
      const tx = db.transaction(["attempts", "sessions"], "readwrite");
      await Promise.all([
        ...sessions.map((s) => tx.objectStore("sessions").put(s)),
        ...attempts.map((a) => tx.objectStore("attempts").put(a)),
        tx.done,
      ]);
    },

    /**
     * 採点の確定（設計計画書 4.2）。1つのトランザクションで記録を足し、手書きのデータを消す。
     * 途中で失敗したら全部取り消される。
     */
    async commit(session: S, attempts: readonly A[]): Promise<void> {
      const db = await get();
      const tx = db.transaction(["attempts", "sessions", "draft"], "readwrite");
      await Promise.all([
        tx.objectStore("sessions").put(session),
        ...attempts.map((a) => tx.objectStore("attempts").put(a)),
        tx.objectStore("draft").delete(DRAFT_KEY),
        tx.done,
      ]);
    },

    /** 統計データをクリア（仕様書 7.7）。解答記録・回の記録・未完了の回を消す */
    async clear(): Promise<void> {
      const db = await get();
      const tx = db.transaction(["attempts", "sessions", "draft"], "readwrite");
      await Promise.all([
        tx.objectStore("attempts").clear(),
        tx.objectStore("sessions").clear(),
        tx.objectStore("draft").clear(),
        tx.done,
      ]);
    },

    /** 採点前の回。同時に1つまで */
    drafts: {
      /** 検査して返す。ないか、壊れていれば null */
      async load(): Promise<D | null> {
        const db = await get();
        return sanitizeDraft(await db.get("draft", DRAFT_KEY));
      },

      /** 書き込みが確定する（トランザクションが終わる）まで待つ。直後に閉じても消えないように */
      async save(draft: D): Promise<void> {
        const db = await get();
        const tx = db.transaction("draft", "readwrite");
        await Promise.all([tx.store.put(draft, DRAFT_KEY), tx.done]);
      },

      async remove(): Promise<void> {
        const db = await get();
        await db.delete("draft", DRAFT_KEY);
      },
    },
  };
}
