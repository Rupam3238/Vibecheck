export function createUI(actions) {
  const $ = (id) => document.getElementById(id);
  const people = new Map();
  const pending = new Map();
  let focusId = null;
  let handlers = {};

  const el = (tag, props = {}, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };
  const reading = () => document.body.classList.contains("read");
  const sorted = (person) => [...person.bullets.values()].sort((a, b) => a.order - b.order);

  function grow(textarea) {
    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }

  function place(parent, nodes) {
    const focused = document.activeElement;
    nodes.forEach((node, index) => {
      if (parent.children[index] !== node) parent.insertBefore(node, parent.children[index] || null);
    });
    // Moving a node drops its focus; give it back so typing is not interrupted.
    if (focused && parent.contains(focused) && document.activeElement !== focused) focused.focus({ preventScroll: true });
  }

  function later(key, callback) {
    clearTimeout(pending.get(key)?.timer);
    pending.set(key, { callback, timer: setTimeout(() => flush(key), 500) });
  }

  function flush(key) {
    const queued = pending.get(key);
    if (!queued) return;
    clearTimeout(queued.timer);
    pending.delete(key);
    queued.callback();
  }

  function flushEdits() {
    for (const key of [...pending.keys()]) flush(key);
  }

  function addBullet(personId, afterId) {
    const person = people.get(personId);
    if (!person) return;
    const list = sorted(person);
    const index = afterId ? list.findIndex((bullet) => bullet.id === afterId) : list.length - 1;
    const previous = list[index]?.order ?? 0;
    const order = list[index + 1]
      ? (previous + list[index + 1].order) / 2
      : Math.max(Date.now(), previous + 1);
    const id = actions.createId();
    const bullet = makeBullet(personId, id);
    bullet.order = order;
    person.bullets.set(id, bullet);
    const updatedList = sorted(person);
    place(person.list, updatedList.map((item) => item.li));
    focusId = id;
    grow(bullet.input);
    bullet.input.focus();
    actions.onSaveBullet(personId, id, { text: "", order });
  }

  function removeBullet(personId, id) {
    clearTimeout(pending.get(id)?.timer);
    pending.delete(id);
    actions.onDeleteBullet(personId, id);
  }

  // First tap arms the button, a second tap within 3 seconds deletes.
  function twoStep(button, armedText, run) {
    const label = button.textContent;
    let armedAt = 0;
    let timer;
    const reset = () => {
      clearTimeout(timer);
      armedAt = 0;
      button.textContent = label;
      button.classList.remove("armed");
    };
    button.onclick = () => {
      if (!armedAt) {
        armedAt = Date.now();
        button.textContent = armedText;
        button.classList.add("armed");
        timer = setTimeout(reset, 3000);
      } else if (Date.now() - armedAt > 400) { // ignore accidental double taps
        reset();
        run();
      }
    };
  }

  function makeBullet(personId, id) {
    const input = el("textarea", { rows: 1, readOnly: reading(), ariaLabel: "Note", placeholder: "Write a note" });
    input.oninput = () => {
      grow(input);
      const value = input.value;
      later(id, () => actions.onSaveBullet(personId, id, { text: value }));
    };
    input.onblur = () => flush(id);
    input.onkeydown = (event) => {
      if (reading() || event.isComposing) return;
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        flush(id);
        addBullet(personId, id);
      } else if (event.key === "Backspace" && !input.value) {
        event.preventDefault();
        const previous = input.parentNode.previousElementSibling?.firstChild;
        removeBullet(personId, id);
        previous?.focus();
      }
    };
    input.addEventListener("beforeinput", (event) => {
      if (event.inputType === "insertLineBreak" && !reading()) {
        event.preventDefault();
        flush(id);
        addBullet(personId, id);
      }
    });
    const del = el("button", { className: "del", textContent: "×", type: "button", title: "Delete note", ariaLabel: "Delete note" });
    twoStep(del, "Delete?", () => removeBullet(personId, id));
    const pin = el("button", { className: "pin", textContent: "★", type: "button", title: "Remember before helping", ariaLabel: "Remember before helping" });
    const li = el("li", {}, input, pin, del);
    pin.onclick = () => actions.onSaveBullet(personId, id, { pin: !li.classList.contains("pinned") });
    return { id, input, li, order: 0, text: "" };
  }

  function renderBullets(personId, snapshot) {
    const person = people.get(personId);
    if (!person) return;
    const seen = new Set();
    snapshot.forEach((document) => {
      const data = document.data();
      seen.add(document.id);
      let bullet = person.bullets.get(document.id);
      if (!bullet) person.bullets.set(document.id, (bullet = makeBullet(personId, document.id)));
      bullet.order = Number.isFinite(data.order) ? data.order : 0;
      bullet.text = typeof data.text === "string" ? data.text : "";
      bullet.pin = data.pin === true;
      bullet.li.classList.toggle("pinned", bullet.pin);
      if (!pending.has(document.id) && bullet.input.value !== bullet.text) bullet.input.value = bullet.text;
    });
    for (const [id, bullet] of person.bullets) {
      if (!seen.has(id)) {
        bullet.li.remove();
        person.bullets.delete(id);
      }
    }
    const list = sorted(person);
    place(person.list, list.map((bullet) => bullet.li));
    list.forEach((bullet) => grow(bullet.input));
    if ($("search").value) filter();
    if (person.bullets.has(focusId)) {
      person.bullets.get(focusId).input.focus();
      focusId = null;
    }
  }

  function shrink(file) {
    return createImageBitmap(file).then((image) => {
      const scale = Math.min(1, 600 / Math.max(image.width, image.height));
      const canvas = el("canvas", {
        width: Math.round(image.width * scale),
        height: Math.round(image.height * scale)
      });
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser could not prepare the selected photo.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      return canvas.toDataURL("image/jpeg", 0.75);
    });
  }

  function setReadOnly(readOnly) {
    document.body.classList.toggle("read", readOnly);
    $("mode").textContent = readOnly ? "Edit" : "Read";
    document.querySelectorAll("textarea, .name").forEach((node) => { node.readOnly = readOnly; });
    document.querySelectorAll(".photo input").forEach((node) => { node.disabled = readOnly; });
    document.querySelectorAll(".mutate").forEach((node) => { node.hidden = readOnly; });
  }

  function createCard(id) {
    const name = el("input", { className: "name", placeholder: "Name", readOnly: reading(), ariaLabel: "Name" });
    const image = el("img", { alt: "", hidden: true });
    const hint = el("span", { textContent: "Add picture" });
    const picker = el("input", { type: "file", accept: "image/*", hidden: true, disabled: reading() });
    const photo = el("label", { className: "photo" }, image, hint, picker);
    const list = el("ul");
    const add = el("button", { className: "mutate", textContent: "Add note", type: "button" });
    const remove = el("button", { className: "mutate danger", textContent: "Delete person", type: "button" });
    const node = el("section", { className: "card" },
      photo,
      name,
      list,
      el("div", { className: "row" }, add, remove)
    );
    const person = { id, node, name, image, hint, picker, list, bullets: new Map(), created: 0, photo: "" };
    people.set(id, person);
    actions.extras.decorate(person, photo);

    name.oninput = () => {
      const value = name.value;
      later(id, () => actions.onSaveName(id, value));
    };
    name.onblur = () => flush(id);
    photo.onclick = (event) => {
      if (reading()) event.preventDefault();
    };
    picker.onchange = async () => {
      try {
        if (picker.files?.[0]) actions.onSavePhoto(id, await shrink(picker.files[0]));
      } catch (error) {
        setMessage(`Photo could not be saved: ${error.message}`);
      } finally {
        picker.value = "";
      }
    };
    add.onclick = () => addBullet(id);
    twoStep(remove, "Tap again to delete", () => {
      clearTimeout(pending.get(id)?.timer);
      pending.delete(id);
      for (const bulletId of person.bullets.keys()) {
        clearTimeout(pending.get(bulletId)?.timer);
        pending.delete(bulletId);
      }
      actions.onDeletePerson(id, [...person.bullets.keys()]);
    });
    return person;
  }

  function filter() {
    const query = $("search").value.toLocaleLowerCase();
    people.forEach((person) => {
      person.node.hidden = ![person.name, ...[...person.bullets.values()].map((b) => b.input)].some((field) => field.value.toLocaleLowerCase().includes(query)) || !actions.extras.visible(person);
    });
  }

  function dropPerson(id) {
    const person = people.get(id);
    if (!person) return;
    person.node.remove();
    people.delete(id);
  }

  function setMessage(message, isError = false) {
    $("msg").textContent = message;
    $("msg").classList.toggle("error", isError);
  }
  $("msg").onclick = () => { if ($("msg").classList.contains("error")) setMessage(""); };
  const menu = document.querySelector("details");
  addEventListener("click", (e) => { if (!menu.contains(e.target)) menu.open = false; });
  addEventListener("keydown", (e) => { if (e.key === "Escape") menu.open = false; });
  $("erase").onclick = () => actions.onErase();

  $("search").oninput = filter;
  $("add").onclick = () => {
    $("search").value = "";
    focusId = actions.onAddPerson();
  };
  $("mode").onclick = () => {
    flushEdits();
    setReadOnly(!reading());
  };
  $("export").onclick = () => {
    flushEdits();
    actions.onExport();
  };
  $("import").onclick = () => $("file").click();
  $("file").onchange = () => {
    const file = $("file").files?.[0];
    try {
      if (file) actions.onImport(file);
    } finally {
      $("file").value = "";
    }
  };
  $("in").onclick = () => handlers.onSignIn?.();
  $("out").onclick = () => {
    flushEdits();
    handlers.onSignOut?.();
  };

  addEventListener("pagehide", flushEdits);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flushEdits();
  });

  return {
    arrange() {
      place($("grid"), actions.extras.sort([...people.values()]).map((person) => person.node));
      filter();
    },
    clearPeople() {
      for (const id of people.keys()) dropPerson(id);
    },
    flushEdits,
    getBackup() {
      return [...people.values()].map((person) => ({
        id: person.id,
        name: person.name.value,
        photo: person.photo,
        created: person.created,
        ...person.extra,
        bullets: sorted(person).map((bullet) => ({
          id: bullet.id,
          text: bullet.input.value,
          order: bullet.order,
          pin: bullet.pin === true
        }))
      }));
    },
    renderBullets,
    renderPeople(snapshot) {
      const seen = new Set();
      const order = [];
      snapshot.forEach((document) => {
        const data = document.data();
        seen.add(document.id);
        const person = people.get(document.id) || createCard(document.id);
        person.created = Number.isFinite(data.created) ? data.created : 0;
        person.photo = typeof data.photo === "string" ? data.photo : "";
        if (!pending.has(document.id) && person.name.value !== (data.name || "")) {
          person.name.value = data.name || "";
        }
        const hasPhoto = /^data:image\/jpeg;base64,/.test(person.photo);
        if (hasPhoto && person.image.src !== person.photo) person.image.src = person.photo;
        person.image.hidden = !hasPhoto;
        person.hint.hidden = hasPhoto;
        actions.extras.update(person, data);
        order.push(person);
      });
      for (const id of people.keys()) {
        if (!seen.has(id)) dropPerson(id);
      }
      place($("grid"), actions.extras.sort(order).map((person) => person.node));
      const currentMessage = $("msg").textContent;
      const routineMessage = !currentMessage || currentMessage === "Loading your notebook…" ||
        currentMessage === "No one here yet. Press Add person.";
      if (routineMessage) setMessage(order.length ? "" : "No one here yet. Press Add person.");
      filter();
      setReadOnly(reading());
      if (people.has(focusId)) {
        people.get(focusId).name.focus();
        focusId = null;
      }
    },
    setAuthState(authenticated) {
      $("in").hidden = authenticated;
      $("tools").hidden = !authenticated;
      $("sync").hidden = !authenticated;
    },
    setHandlers(nextHandlers) {
      handlers = nextHandlers;
    },
    setMessage,
    setSyncStatus(message) {
      $("sync").textContent = message;
      $("sync").dataset.state = message === "Synced" ? "synced" :
        message.startsWith("Offline") ? "offline" : "waiting";
    }
  };
}
