// Folders, familiarity rating, photo position, ordering and view settings.
import { watch, save, remove, createId } from "./data.js";

const FIELDS = ["level", "pos", "px", "py", "pz", "folder"];
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const $ = (id) => document.getElementById(id);

function frameImage(p) {
  const at = `${p.extra.px ?? 50}% ${p.extra.py ?? 50}%`;
  Object.assign(p.image.style, { objectPosition: at, transformOrigin: at, transform: `scale(${p.extra.pz ?? 1})` });
}

export function createExtras(write) {
  let folders = [], current = "", cards = [], stops = [], refresh = () => {};
  let view = { hide: false, photo: 14, scale: 100, sort: "custom" };
  const rank = (p) => p.extra.pos ?? p.created;
  const byId = (id) => folders.find((f) => f.id === id);
  const path = (f, depth = 0) => (byId(f.parent) && depth < 20 ? path(byId(f.parent), depth + 1) + " › " : "") + f.name;
  const inside = (id, depth = 0) => !current || id === current || (!!byId(id)?.parent && depth < 20 && inside(byId(id).parent, depth + 1));
  const setPerson = (p, data) => write(save("people", p.id, data));

  function fill(select, first, value) {
    select.replaceChildren(el("option", { value: "", textContent: first }),
      ...folders.map((f) => ({ id: f.id, label: path(f) })).sort((a, b) => a.label.localeCompare(b.label))
        .map((f) => el("option", { value: f.id, textContent: f.label })));
    select.value = byId(value) ? value : "";
  }

  function applyView() {
    document.body.classList.toggle("nophoto", view.hide);
    document.documentElement.style.fontSize = view.scale + "%";
    document.documentElement.style.setProperty("--photo", view.photo + "rem");
    $("hide").textContent = view.hide ? "Show photos" : "Hide photos";
    $("psize").value = view.photo;
    $("scale").value = view.scale;
    $("sortby").value = view.sort;
    document.body.classList.toggle("sorted", view.sort !== "custom");
    refresh();
  }
  const setView = (change) => { Object.assign(view, change); applyView(); write(save("settings", "view", { ...view })); };

  const open = (id) => { current = id; drawNav(); refresh(); };
  function folderButton(id, label, className) {
    const b = el("button", { type: "button", className, textContent: label, onclick: () => open(id) });
    b.ondragover = (e) => { e.preventDefault(); b.classList.add("over"); };
    b.ondragleave = () => b.classList.remove("over");
    b.ondrop = (e) => {
      e.preventDefault();
      b.classList.remove("over");
      const p = cards.find((c) => c.id === e.dataTransfer.getData("text/plain"));
      if (p) setPerson(p, { folder: id });
    };
    return b;
  }
  function drawNav() {
    const trail = [];
    for (let f = byId(current); f && trail.length < 20; f = byId(f.parent)) trail.unshift(f);
    $("crumbs").replaceChildren(folderButton("", "All people", current ? "crumb" : "crumb here"),
      ...trail.map((f) => folderButton(f.id, f.name, f.id === current ? "crumb here" : "crumb")));
    const count = (id) => cards.filter((p) => {
      for (let f = byId(p.extra.folder), i = 0; f && i < 20; f = byId(f.parent), i++) if (f.id === id) return true;
      return false;
    }).length;
    const children = folders.filter((f) => (byId(f.parent) ? f.parent : "") === current)
      .sort((a, b) => a.name.localeCompare(b.name));
    $("chips").replaceChildren(...children.map((f) => folderButton(f.id, `📁 ${f.name} (${count(f.id)})`, "chip")));
    $("renamefolder").hidden = $("delfolder").hidden = !byId(current);
  }

  function redraw() {
    if (current && !byId(current)) current = "";
    drawNav();
    cards.forEach((p) => fill(p.select, "No folder", p.extra.folder));
    refresh();
  }

  $("newfolder").onclick = () => {
    const name = prompt(current ? `New folder inside "${byId(current).name}"` : "New folder name")?.trim();
    if (!name) return;
    const id = createId();
    write(save("folders", id, { name, parent: current }));
    current = id;
    drawNav();
  };
  $("renamefolder").onclick = () => {
    const f = byId(current);
    const name = f && prompt("Rename folder", f.name)?.trim();
    if (name) write(save("folders", f.id, { name }));
  };
  $("delfolder").onclick = () => {
    const f = byId(current);
    if (!f || !confirm(`Delete folder "${f.name}"? People and subfolders move up one level.`)) return;
    const parent = f.parent || "";
    cards.filter((p) => p.extra.folder === f.id).forEach((p) => setPerson(p, { folder: parent }));
    folders.filter((x) => x.parent === f.id).forEach((x) => write(save("folders", x.id, { parent })));
    current = parent;
    write(remove("folders", f.id));
  };
  $("hide").onclick = () => setView({ hide: !view.hide });
  $("sortby").onchange = () => setView({ sort: $("sortby").value });
  $("psize").oninput = () => document.documentElement.style.setProperty("--photo", $("psize").value + "rem");
  $("psize").onchange = () => setView({ photo: Number($("psize").value) });
  $("scale").onchange = () => setView({ scale: Number($("scale").value) });

  function move(p, step) {
    const shown = cards.filter((c) => !c.node.hidden);
    const other = shown[shown.indexOf(p) + step];
    if (!other) return;
    const a = rank(p), b = rank(other);
    setPerson(p, { pos: b });
    setPerson(other, { pos: a });
  }

  return {
    folders: () => folders,
    current: () => current,
    visible: (p) => inside(p.extra?.folder || ""),
    start(onChange) {
      refresh = onChange;
      stops = [
        watch("folders", (s) => { folders = s.docs.map((d) => ({ id: d.id, ...d.data() })); redraw(); }),
        watch("settings", (s) => { s.docs.forEach((d) => d.id === "view" && Object.assign(view, d.data())); applyView(); })
      ];
    },
    stop() { stops.forEach((s) => s()); stops = []; folders = []; cards = []; current = ""; },
    decorate(p, photo) {
      p.extra = {};
      const out = el("output");
      const level = el("input", { type: "range", min: 1, max: 10, step: 1, ariaLabel: "How well I know them" });
      level.oninput = () => { out.textContent = level.value + "/10"; };
      level.onchange = () => setPerson(p, { level: Number(level.value) });
      // A tap on 1 changes no value, so save it here.
      level.onpointerup = () => { if (!p.extra.level) level.onchange(); };
      const meter = el("div", { className: "meter" }, el("span", { textContent: "Know them" }), level, out);
      const frame = el("div", { className: "frame" });
      const fix = el("button", { type: "button", className: "fix", textContent: "Reposition" });
      const zoom = el("input", { type: "range", min: 1, max: 3, step: 0.05, value: 1, className: "zoom", ariaLabel: "Zoom photo" });
      zoom.oninput = () => { p.extra.pz = Number(zoom.value); frameImage(p); };
      p.zoom = zoom;
      let moving = false, from = null;
      fix.onclick = () => {
        moving = !moving;
        fix.textContent = moving ? "Save position" : "Reposition";
        frame.classList.toggle("moving", moving);
        if (!moving) setPerson(p, { px: p.extra.px ?? 50, py: p.extra.py ?? 50, pz: p.extra.pz ?? 1 });
      };
      photo.addEventListener("click", (e) => moving && e.preventDefault());
      photo.onpointerdown = (e) => { if (moving) { from = [e.clientX, e.clientY]; photo.setPointerCapture(e.pointerId); } };
      photo.onpointerup = photo.onpointercancel = () => { from = null; };
      photo.onpointermove = (e) => {
        if (!from) return;
        const clamp = (v) => Math.max(0, Math.min(100, v));
        p.extra.px = clamp((p.extra.px ?? 50) - (e.clientX - from[0]) / 2);
        p.extra.py = clamp((p.extra.py ?? 50) - (e.clientY - from[1]) / 2);
        frameImage(p);
        from = [e.clientX, e.clientY];
      };
      photo.replaceWith(frame);
      frame.append(photo, fix, zoom);
      p.select = el("select", { ariaLabel: "Folder" });
      p.select.onchange = () => setPerson(p, { folder: p.select.value });
      const button = (textContent, title, step) => el("button", { type: "button", textContent, title, ariaLabel: title, onclick: () => move(p, step) });
      const grip = el("span", { className: "grip", textContent: "⠿", title: "Drag to move" });
      grip.onpointerdown = () => { p.node.draggable = true; };
      grip.onpointerup = () => { p.node.draggable = false; };
      p.node.ondragstart = (e) => e.dataTransfer.setData("text/plain", p.id);
      p.node.ondragend = () => { p.node.draggable = false; };
      p.node.ondragover = (e) => e.preventDefault();
      p.node.ondrop = (e) => {
        e.preventDefault();
        if (view.sort !== "custom") return;
        const dragged = cards.find((c) => c.id === e.dataTransfer.getData("text/plain"));
        if (!dragged || dragged === p) return;
        const side = cards.indexOf(dragged) < cards.indexOf(p) ? 1 : -1;
        const next = cards[cards.indexOf(p) + side];
        setPerson(dragged, { pos: next ? (rank(p) + rank(next)) / 2 : rank(p) + side });
      };
      frame.after(meter);
      p.node.append(el("div", { className: "extra" }, grip, button("←", "Move earlier", -1), button("→", "Move later", 1), p.select));
      p.meter = { level, out };
    },
    update(p, data) {
      const held = p.node.querySelector(".moving") ? { px: p.extra.px, py: p.extra.py, pz: p.extra.pz } : {};
      p.extra = Object.fromEntries(FIELDS.filter((k) => data[k] !== undefined).map((k) => [k, data[k]]));
      Object.assign(p.extra, held);
      p.node.style.setProperty("--hue", data.level ? (data.level - 1) * 14 : 250);
      p.meter.level.value = data.level || 1;
      p.meter.out.textContent = data.level ? data.level + "/10" : "Not rated";
      p.zoom.value = p.extra.pz ?? 1;
      frameImage(p);
      fill(p.select, "No folder", data.folder);
    },
    sort(list) {
      const by = { name: (a, b) => a.name.value.localeCompare(b.name.value), high: (a, b) => (b.extra.level || 0) - (a.extra.level || 0), low: (a, b) => (a.extra.level || 0) - (b.extra.level || 0) }[view.sort];
      cards = [...list].sort((a, b) => by?.(a, b) || rank(a) - rank(b));
      drawNav();
      return cards;
    }
  };
}
