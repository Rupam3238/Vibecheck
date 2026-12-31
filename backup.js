const MAX_DOCUMENT_BYTES = 900_000;
const encoder = new TextEncoder();

function object(value, label) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  return value;
}

function documentId(value, label) {
  if (typeof value !== "string" || !value || value === "." || value === ".." ||
      value.includes("/") || encoder.encode(value).length > 1500) {
    throw new Error(`${label} has an invalid document ID.`);
  }
  return value;
}

function text(value, label) {
  if (typeof value !== "string") throw new Error(`${label} must be text.`);
  return value;
}

function finiteNumber(value, label) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number.`);
  }
  return value;
}

function withinDocumentLimit(data, label) {
  if (encoder.encode(JSON.stringify(data)).length > MAX_DOCUMENT_BYTES) {
    throw new Error(`${label} is too large to store in Firestore.`);
  }
}

export function parseBackup(contents) {
  let parsed;
  try {
    parsed = JSON.parse(contents);
  } catch {
    throw new Error("The file is not valid JSON.");
  }

  const root = object(parsed, "Backup");
  if (!Array.isArray(root.people)) throw new Error("Backup must contain a people array.");

  const peopleSeen = new Set();
  const people = root.people.map((value, index) => {
    const person = object(value, `Person ${index + 1}`);
    const id = documentId(person.id, `Person ${index + 1}`);
    if (peopleSeen.has(id)) throw new Error(`Person ID "${id}" appears more than once.`);
    peopleSeen.add(id);

    const name = text(person.name, `Person "${id}" name`);
    const photo = text(person.photo, `Person "${id}" photo`);
    const photoPrefix = "data:image/jpeg;base64,";
    if (photo && (
      !photo.startsWith(`${photoPrefix}/9j/`) ||
      photo.length < photoPrefix.length + 8 ||
      !/^data:image\/jpeg;base64,(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(photo)
    )) {
      throw new Error(`Person "${id}" photo must be an empty value or a JPEG data URL.`);
    }
    const created = finiteNumber(person.created, `Person "${id}" created value`);
    if (!Array.isArray(person.bullets)) throw new Error(`Person "${id}" must contain a notes array.`);
    const personData = { name, photo, created };
    withinDocumentLimit(personData, `Person "${id}"`);

    const bulletIds = new Set();
    const bullets = person.bullets.map((value, bulletIndex) => {
      const bullet = object(value, `Person "${id}" note ${bulletIndex + 1}`);
      const bulletId = documentId(bullet.id, `Person "${id}" note ${bulletIndex + 1}`);
      if (bulletIds.has(bulletId)) throw new Error(`Note ID "${bulletId}" appears more than once for person "${id}".`);
      bulletIds.add(bulletId);
      const bulletData = {
        text: text(bullet.text, `Note "${bulletId}" text`),
        order: finiteNumber(bullet.order, `Note "${bulletId}" order`)
      };
      withinDocumentLimit(bulletData, `Note "${bulletId}"`);
      return { id: bulletId, ...bulletData, pin: bullet.pin === true };
    });

    const extra = {};
    for (const key of ["level", "pos", "px", "py", "pz"]) if (person[key] !== undefined) extra[key] = finiteNumber(person[key], key);
    if (person.folder !== undefined) extra.folder = text(person.folder, "folder");
    return { id, ...personData, extra, bullets };
  });

  people.folders = (Array.isArray(root.folders) ? root.folders : []).map((f) => ({
    id: documentId(f.id, "Folder"), name: text(f.name, "Folder name"), parent: text(f.parent || "", "Folder parent")
  }));
  return people;
}

export function createBackupDownload(people, folders) {
  const contents = JSON.stringify({ people, folders }, null, 2);
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `vibecheck-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
