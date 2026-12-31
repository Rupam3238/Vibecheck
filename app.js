import { signIn, signOut, watchAuth, isAllowedUser } from "./auth.js";
import {
  createId,
  deleteBullet,
  deletePerson,
  eraseLocalCopy,
  hasPendingWrites,
  listenForBullets,
  listenForPeople,
  onWriteState,
  saveBullet,
  savePerson
} from "./data.js";
import { createExtras } from "./extras.js";
import { save } from "./data.js";
import { createUI } from "./ui.js";
import { createBackupDownload, parseBackup } from "./backup.js";

let peopleListener = null;
const bulletListeners = new Map();
const snapshotPending = new Set();
let pendingWrites = 0;
let online = navigator.onLine;

const extras = createExtras((promise) => write(promise));
const ui = createUI({
  extras,
  createId,
  onAddPerson,
  onSaveName: (id, name) => write(savePerson(id, { name })),
  onSavePhoto: (id, photo) => write(savePerson(id, { photo })),
  onSaveBullet: (personId, bulletId, data) => write(saveBullet(personId, bulletId, data)),
  onDeleteBullet: (personId, bulletId) => write(deleteBullet(personId, bulletId)),
  onDeletePerson: (id, bulletIds) => write(deletePerson(id, bulletIds)),
  onExport: () => createBackupDownload(ui.getBackup(), extras.folders()),
  onImport: importFile,
  onErase: eraseDevice
});

async function eraseDevice() {
  ui.flushEdits();
  await new Promise((done) => setTimeout(done, 100));
  if (hasPendingWrites() || snapshotPending.size) {
    showError("Some changes have not synced yet. Go online, wait for Synced, then try again.");
    return;
  }
  if (!confirm("Sign out and erase the saved copy from this device? Close other Vibecheck tabs first. Your online notes stay.")) return;
  try {
    stopNotebookListeners();
    extras.stop();
    await signOut();
    await eraseLocalCopy();
    location.reload();
  } catch (error) {
    showError(`This device's copy was not erased: ${error.message}. Close other tabs and try again.`);
  }
}

function showError(message) {
  ui.setMessage(message, true);
}

function write(promise) {
  promise.catch((error) => showError(error.code === "permission-denied"
    ? "Not saved: Firebase refused it. Publish the latest firestore.rules, then try again."
    : `Changes could not be saved: ${error.message}`));
}

function updateSyncStatus() {
  const hasPendingChanges = pendingWrites > 0 || snapshotPending.size > 0;
  if (!online) {
    ui.setSyncStatus(hasPendingChanges ? "Offline - waiting to sync" : "Offline");
  } else if (hasPendingChanges) {
    ui.setSyncStatus("Waiting to sync");
  } else {
    ui.setSyncStatus("Synced");
  }
}

function setSnapshotPending(key, hasPendingWrites) {
  if (hasPendingWrites) snapshotPending.add(key);
  else snapshotPending.delete(key);
  updateSyncStatus();
}

function onAddPerson() {
  const id = createId();
  write(savePerson(id, { name: "", photo: "", created: Date.now(), folder: extras.current() }));
  return id;
}

function listenToPersonBullets(personId) {
  if (bulletListeners.has(personId)) return;
  const unsubscribe = listenForBullets(personId, (snapshot) => {
    setSnapshotPending(`bullets:${personId}`, snapshot.metadata.hasPendingWrites);
    ui.renderBullets(personId, snapshot.docs);
  }, (error) => showError(`Notes could not be loaded: ${error.message}`));
  bulletListeners.set(personId, unsubscribe);
}

function stopPersonBullets(personId) {
  bulletListeners.get(personId)?.();
  bulletListeners.delete(personId);
  setSnapshotPending(`bullets:${personId}`, false);
}

function stopNotebookListeners() {
  peopleListener?.();
  peopleListener = null;
  for (const id of bulletListeners.keys()) stopPersonBullets(id);
  snapshotPending.clear();
  updateSyncStatus();
}

async function importFile(file) {
  let records;
  try {
    records = parseBackup(await file.text());
  } catch (error) {
    showError(`Backup was not imported: ${error.message}`);
    return;
  }
  if (!confirm(`Restore ${records.length} people? Matching entries are overwritten; other entries are kept.`)) return;

  const writes = records.folders.map(({ id, ...folder }) => save("folders", id, folder));
  for (const person of records) {
    writes.push(savePerson(person.id, {
      name: person.name,
      photo: person.photo,
      created: person.created,
      ...person.extra
    }));
    for (const bullet of person.bullets) {
      writes.push(saveBullet(person.id, bullet.id, {
        text: bullet.text,
        order: bullet.order,
        pin: bullet.pin
      }));
    }
  }

  ui.setMessage(`Restoring ${records.length} people. Changes will sync when online.`);
  Promise.all(writes).then(() => {
    ui.setMessage(`Restored ${records.length} people.`);
  }).catch((error) => {
    showError(`Backup restore could not be saved completely: ${error.message}`);
  });
}

ui.setAuthState(false);
ui.setMessage("Sign in to open your notebook.");
onWriteState((count) => {
  pendingWrites = count;
  updateSyncStatus();
});
addEventListener("online", () => {
  online = true;
  updateSyncStatus();
});
addEventListener("offline", () => {
  online = false;
  updateSyncStatus();
});
updateSyncStatus();

watchAuth((user) => {
  stopNotebookListeners();
  extras.stop();
  ui.clearPeople();
  const allowed = isAllowedUser(user);
  ui.setAuthState(allowed);

  if (user && !allowed) {
    ui.setMessage(`${user.email || "This account"} is not allowed to open this notebook.`);
    signOut().catch((error) => showError(`Could not sign out the unauthorized account: ${error.message}`));
    return;
  }
  if (!allowed) {
    ui.setMessage("Sign in to open your notebook.");
    return;
  }

  ui.setMessage("Loading your notebook…");
  extras.start(() => ui.arrange());
  peopleListener = listenForPeople((snapshot) => {
    setSnapshotPending("people", snapshot.metadata.hasPendingWrites);
    ui.renderPeople(snapshot.docs);
    for (const person of snapshot.docs) listenToPersonBullets(person.id);
    for (const id of bulletListeners.keys()) {
      if (!snapshot.docs.some((person) => person.id === id)) stopPersonBullets(id);
    }
  }, (error) => showError(`Your notebook could not be loaded: ${error.message}`));
});

ui.setHandlers({
  onSignIn: () => {
    signIn().catch((error) => {
      if (error.code === "auth/popup-blocked") {
        showError("Sign-in pop-up was blocked. Allow pop-ups for this site, then try again.");
      } else if (error.code === "auth/popup-closed-by-user") {
        showError("Sign-in was closed before it finished.");
      } else {
        showError(`Could not sign in: ${error.message}`);
      }
    });
  },
  onSignOut: () => {
    ui.flushEdits();
    signOut().catch((error) => showError(`Could not sign out: ${error.message}`));
  }
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.error("Service worker registration failed:", error);
  });
}
