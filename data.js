import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { firebaseApp } from "./auth.js";

const db = initializeFirestore(firebaseApp, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
const peopleCollection = collection(db, "people");
let pendingWrites = 0;
const writeListeners = new Set();

function notifyWriteListeners() {
  for (const listener of writeListeners) listener(pendingWrites);
}

function trackWrite(operation) {
  pendingWrites += 1;
  notifyWriteListeners();
  return Promise.resolve().then(operation).finally(() => {
    pendingWrites -= 1;
    notifyWriteListeners();
  });
}

export const createId = () => doc(peopleCollection).id;
export const listenForPeople = (onNext, onError) =>
  onSnapshot(peopleCollection, { includeMetadataChanges: true }, onNext, onError);
export const listenForBullets = (personId, onNext, onError) =>
  onSnapshot(collection(db, "people", personId, "bullets"), { includeMetadataChanges: true }, onNext, onError);

export const savePerson = (id, data) =>
  trackWrite(() => setDoc(doc(db, "people", id), data, { merge: true }));
export const saveBullet = (personId, bulletId, data) =>
  trackWrite(() => setDoc(doc(db, "people", personId, "bullets", bulletId), data, { merge: true }));
export const deleteBullet = (personId, bulletId) =>
  trackWrite(() => deleteDoc(doc(db, "people", personId, "bullets", bulletId)));
export const deletePerson = (personId, bulletIds) =>
  trackWrite(async () => {
    await Promise.all(bulletIds.map((id) => deleteDoc(doc(db, "people", personId, "bullets", id))));
    await deleteDoc(doc(db, "people", personId));
  });

export const watch = (name, onNext) => onSnapshot(collection(db, name), onNext, (error) => {
  document.getElementById("msg").textContent = `Could not load ${name}. Publish firestore.rules in Firebase. (${error.code})`;
});
export const save = (name, id, data) => trackWrite(() => setDoc(doc(db, name, id), data, { merge: true }));
export const remove = (name, id) => trackWrite(() => deleteDoc(doc(db, name, id)));

export function onWriteState(listener) {
  writeListeners.add(listener);
  listener(pendingWrites);
  return () => writeListeners.delete(listener);
}
