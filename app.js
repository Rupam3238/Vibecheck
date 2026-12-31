import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, setDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const ALLOWED = ["duttarupam027@gmail.com", "falcongaming803@gmail.com"];
const app = initializeApp({
  apiKey: "AIzaSyD61VBVnApp3cpz2BTZnNUwNdtnesagSSY",
  authDomain: "vibecheckforme.firebaseapp.com",
  projectId: "vibecheckforme",
  storageBucket: "vibecheckforme.firebasestorage.app",
  messagingSenderId: "463081553435",
  appId: "1:463081553435:web:65b6a535f8012ec7c402be"
});
const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const people = new Map();
const pending = new Map();
let stop = null;
let focusId = null; // new note or person to focus once it appears

const fail = (e) => { $("msg").textContent = "That did not save or load: " + e.message; };
const personRef = (id) => doc(db, "people", id);
const bulletRef = (pid, id) => doc(db, "people", pid, "bullets", id);
const newId = () => doc(collection(db, "people")).id;
// Writes are not awaited: offline, the promise resolves only after reconnecting.
const save = (ref, data) => setDoc(ref, data, { merge: true }).catch(fail);

function later(key, fn) {
  clearTimeout(pending.get(key)?.timer);
  pending.set(key, { fn, timer: setTimeout(() => flush(key), 500) });
}
function flush(key) {
  const p = pending.get(key);
  if (!p) return;
  clearTimeout(p.timer);
  pending.delete(key);
  p.fn();
}
const flushAll = () => [...pending.keys()].forEach(flush);
addEventListener("pagehide", flushAll);
document.addEventListener("visibilitychange", () => document.hidden && flushAll());

const grow = (t) => { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; };
const reading = () => document.body.classList.contains("read");

function place(parent, nodes) {
  nodes.forEach((n, i) => { if (parent.children[i] !== n) parent.insertBefore(n, parent.children[i] || null); });
}

function sorted(p) { return [...p.bullets.values()].sort((a, b) => a.order - b.order); }

function addBullet(pid, after) {
  const p = people.get(pid);
  const list = sorted(p);
  const i = after ? list.findIndex((b) => b.id === after) : list.length - 1;
  const prev = list[i]?.order ?? 0;
  const order = list[i + 1] ? (prev + list[i + 1].order) / 2 : Math.max(Date.now(), prev + 1);
  const id = newId();
  save(bulletRef(pid, id), { text: "", order });
  focusId = id;
}

function removeBullet(pid, id) {
  clearTimeout(pending.get(id)?.timer);
  pending.delete(id);
  deleteDoc(bulletRef(pid, id)).catch(fail);
}

function bulletNode(pid, id) {
  const input = el("textarea", { rows: 1, readOnly: reading(), ariaLabel: "Note" });
  input.oninput = () => { grow(input); const text = input.value; later(id, () => save(bulletRef(pid, id), { text })); };
  input.onblur = () => flush(id);
  input.onkeydown = (e) => {
    if (reading() || e.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); flush(id); addBullet(pid, id); }
    if (e.key === "Backspace" && !input.value) {
      e.preventDefault();
      const prev = input.parentNode.previousElementSibling?.firstChild;
      removeBullet(pid, id);
      prev?.focus();
    }
  };
  // Phone keyboards often report Enter only as a line break.
  input.addEventListener("beforeinput", (e) => {
    if (e.inputType === "insertLineBreak" && !reading()) { e.preventDefault(); flush(id); addBullet(pid, id); }
  });
  return { input, li: el("li", {}, input) };
}

function renderBullets(pid, snap) {
  const p = people.get(pid);
  if (!p) return;
  const seen = new Set();
  snap.forEach((d) => {
    seen.add(d.id);
    let b = p.bullets.get(d.id);
    if (!b) p.bullets.set(d.id, (b = { id: d.id, ...bulletNode(pid, d.id) }));
    b.order = d.data().order;
    b.text = d.data().text;
    if (!pending.has(d.id) && b.input.value !== b.text) b.input.value = b.text;
  });
  for (const [id, b] of p.bullets) if (!seen.has(id)) { b.li.remove(); p.bullets.delete(id); }
  const list = sorted(p);
  place(p.ul, list.map((b) => b.li));
  list.forEach((b) => grow(b.input));
  if (p.bullets.has(focusId)) { p.bullets.get(focusId).input.focus(); focusId = null; }
}

async function shrink(file) {
  const img = await createImageBitmap(file);
  const s = Math.min(1, 600 / Math.max(img.width, img.height));
  const c = el("canvas", { width: img.width * s, height: img.height * s });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.75);
}

function card(id) {
  const name = el("input", { className: "name", placeholder: "Name", readOnly: reading(), ariaLabel: "Name" });
  const img = el("img", { alt: "", hidden: true });
  const hint = el("span", { textContent: "Add picture" });
  const pick = el("input", { type: "file", accept: "image/*", hidden: true });
  const photo = el("label", { className: "photo" }, img, hint, pick);
  const ul = el("ul");
  const add = el("button", { textContent: "Add note" });
  const del = el("button", { textContent: "Delete person" });
  const node = el("section", { className: "card" }, photo, name, ul, el("div", { className: "row" }, add, del));
  const p = { id, node, name, img, hint, ul, bullets: new Map() };
  people.set(id, p);
  name.oninput = () => { const v = name.value; later(id, () => save(personRef(id), { name: v })); };
  name.onblur = () => flush(id);
  photo.onclick = (e) => { if (reading()) e.preventDefault(); };
  pick.onchange = async () => {
    try { if (pick.files[0]) save(personRef(id), { photo: await shrink(pick.files[0]) }); } catch (e) { fail(e); }
  };
  add.onclick = () => addBullet(id);
  del.onclick = () => {
    if (!confirm(`Delete ${name.value || "this person"} and all their notes?`)) return;
    clearTimeout(pending.get(id)?.timer);
    pending.delete(id);
    [...p.bullets.keys()].forEach((b) => removeBullet(id, b));
    deleteDoc(personRef(id)).catch(fail);
  };
  p.stop = onSnapshot(collection(db, "people", id, "bullets"), (s) => renderBullets(id, s), fail);
  return p;
}

function filter() {
  const q = $("search").value.toLowerCase();
  people.forEach((p) => { p.node.hidden = !p.name.value.toLowerCase().includes(q); });
}

function drop(id) {
  const p = people.get(id);
  p.stop();
  p.node.remove();
  people.delete(id);
}

function renderPeople(snap) {
  const seen = new Set();
  const order = [];
  snap.forEach((d) => {
    const data = d.data();
    seen.add(d.id);
    const p = people.get(d.id) || card(d.id);
    p.created = data.created || 0;
    p.photo = data.photo || "";
    if (!pending.has(d.id) && p.name.value !== (data.name || "")) p.name.value = data.name || "";
    const ok = p.photo.startsWith("data:image/");
    if (ok) p.img.src = p.photo;
    p.img.hidden = !ok;
    p.hint.hidden = ok;
    order.push(p);
  });
  for (const id of people.keys()) if (!seen.has(id)) drop(id);
  place($("grid"), order.sort((a, b) => a.created - b.created).map((p) => p.node));
  $("msg").textContent = order.length ? "" : "No one here yet. Press Add person.";
  filter();
  if (people.has(focusId)) { people.get(focusId).name.focus(); focusId = null; }
}

onAuthStateChanged(auth, (user) => {
  stop?.();
  stop = null;
  [...people.keys()].forEach(drop);
  const ok = !!user && ALLOWED.includes(user.email);
  $("in").hidden = ok;
  $("tools").hidden = !ok;
  $("msg").textContent = ok ? "Loading…" : "Sign in to open your notebook.";
  if (user && !ok) signOut(auth).then(() => { $("msg").textContent = user.email + " is not allowed here."; });
  if (ok) stop = onSnapshot(collection(db, "people"), renderPeople, fail);
});

$("in").onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(fail);
$("out").onclick = () => { flushAll(); signOut(auth); };
$("search").oninput = filter;
$("add").onclick = () => {
  $("search").value = "";
  const id = newId();
  save(personRef(id), { name: "", photo: "", created: Date.now() });
  focusId = id;
};
$("mode").onclick = () => {
  flushAll();
  const read = document.body.classList.toggle("read");
  $("mode").textContent = read ? "Edit" : "Read";
  document.querySelectorAll("textarea, .name").forEach((n) => { n.readOnly = read; });
};

$("export").onclick = () => {
  flushAll();
  const data = [...people.values()].map((p) => ({
    id: p.id, name: p.name.value, photo: p.photo, created: p.created,
    bullets: sorted(p).map((b) => ({ id: b.id, text: b.input.value, order: b.order }))
  }));
  const url = URL.createObjectURL(new Blob([JSON.stringify({ people: data }, null, 2)], { type: "application/json" }));
  el("a", { href: url, download: `vibecheck-${new Date().toISOString().slice(0, 10)}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$("import").onclick = () => $("file").click();
$("file").onchange = async () => {
  try {
    const list = JSON.parse(await $("file").files[0].text()).people;
    if (!Array.isArray(list)) throw new Error("not a Vibecheck backup");
    if (!confirm(`Restore ${list.length} people? Matching entries are overwritten.`)) return;
    for (const p of list) {
      save(personRef(p.id), { name: p.name, photo: p.photo, created: p.created });
      for (const b of p.bullets) save(bulletRef(p.id, b.id), { text: b.text, order: b.order });
    }
  } catch (e) { fail(e); }
  $("file").value = "";
};

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
