import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth, signInAnonymously } from 'firebase/auth';
import { type QueryConstraint, collection, connectFirestoreEmulator, doc, getCount, getDoc, getDocs, getFirestore, limit, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore/lite';
import type { Db, Query, Snap, User } from './host';

/**
 * Общая база на своём сайте: Firebase. Грузится отдельным куском и только когда открыли таблицу.
 * Ключ здесь не секрет, он и так виден в любой странице: что кому можно, решают правила в firestore.rules.
 * Аналитики нет нарочно: об игроке база знает только случайный номер, позывной из готовых слов и результат.
 */
const app = initializeApp({
  apiKey: 'AIzaSyATBrhxKsV0urgXszR-nwH2f9hBuUOdgac',
  authDomain: 'rubycybercat.firebaseapp.com',
  projectId: 'rubycybercat',
  appId: '1:272889235791:web:32bb2a2b09ebd8036e9d3a',
});
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] }), store = getFirestore(app);
// Проверка на своей машине: ?emu ведёт в эмулятор, настоящая таблица не тронута.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('emu')) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(store, '127.0.0.1', 8080);
}

type Found = { id: string; exists(): boolean; data(): Record<string, unknown> | undefined };
const snap = (s: Found): Snap => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: { fromCache: false } });
const ask = (path: string, parts: QueryConstraint[]): Query => {
  const q = query(collection(store, path), ...parts), more = (p: QueryConstraint) => ask(path, [...parts, p]);
  return {
    where: (f, op, v) => more(where(f, op as '==', v)),
    orderBy: (f, dir) => more(orderBy(f, dir)),
    limit: (n) => more(limit(n)),
    count: async () => (await getCount(q)).data().count,
    // Не живая подписка, а один ответ: бесплатных чтений в день 50 000, и подписка съела бы их на каждом чужом заезде.
    onSnapshot(next, error) {
      let on = true;
      getDocs(q).then((s) => on && next({ docs: s.docs.map(snap), metadata: { fromCache: false } }), (e) => on && error?.(e));
      return () => void (on = false);
    },
  };
};

export const db: Db = {
  doc: (path) => ({ get: async () => snap(await getDoc(doc(store, path))), set: (d) => setDoc(doc(store, path), d), update: (d) => updateDoc(doc(store, path), d) }),
  collection: (path) => ask(path, []),
};
export const user: User = {
  /** Номер есть только у тех, кто уже выкладывал результат: смотреть таблицу можно без него. */
  id: async () => (await auth.authStateReady(), auth.currentUser?.uid ?? null),
  can: async () => true,
  join: async () => (await auth.authStateReady(), auth.currentUser ?? (await signInAnonymously(auth)).user).uid,
};
