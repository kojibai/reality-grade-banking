// Drive is a filing projection. An entry never confers ownership or proof validity.
// Final odd placement. It stays excluded from every existing grant.
export const clearedPlacement = Number.MAX_SAFE_INTEGER;
export type Citation = {
  id: string;
  sha: string;
  claim: string | null;
  owner: string | null;
  pulse: string | null;
};
export type Kind = "note" | "folder" | "file" | "link" | "document";
export type Entry = {
  alias?: string;
  nameRevision?: number;
  moveRevision?: number;
  historyHead?: string;
  artifactId?: string;
  documentOwner?: string;
  reuse?: boolean;
  download?: boolean;
  readOnly?: boolean;
  privateInFolder?: boolean;
  basis?: Citation;
  room?: string;
  id: string;
  parent: string;
  kind: Kind;
  name: string;
  sha: string;
  size: number;
  filename: string;
  mime: string;
  previous: string;
  author: string;
  at: number;
};
export type Options = { live?: boolean; reuse?: boolean; download?: boolean; keep?: boolean; discussion?: boolean };
export type Grant = Options & {
  addMode?: "off" | "anyone" | "selected";
  addRevision?: number;
  people?: string[];
  canAdd?: boolean;
  title?: string;
  id: string;
  root: string;
  access: "view" | "edit" | "public";
  sender: string;
  recipient: string;
  items: string[];
};
export type Catalog = { entries: Entry[]; grants: Grant[]; incoming: Grant[] };
export type Opened = {
  historyHead?: string;
  artifactId?: string;
  documentOwner?: string;
  previousHead?: string;
  pulse: string | null;
  claim: string | null;
  sealedAt: number | null;
  file: File;
  payload: Blob;
  owner: string | null;
  sha: string;
  type: string;
  name: string;
  verifyPath: string | null;
};
// Display fields from the admitted file. No second retained copy of either blob.
export type AdmittedFile = Omit<Opened, "file" | "payload"> & {
  payloadSha256: string;
  payloadByteLength: number;
};
export type Seal = (args: {
  kaiUpulse?: string;
  fileBytes: Uint8Array;
  filename: string;
  mime: string;
  options: Record<string, unknown>;
}) => Promise<unknown>;
export type Host = {
  uid: string;
  brand: "Receiz" | "Bankeiz";
  owner: () => string;
  request: (body: Record<string, unknown>) => Promise<Response>;
  identity?: () => Promise<{
    admission?: unknown;
    bytes?: Uint8Array;
    keyFile: unknown;
    unlock: () => string | undefined;
  }>;
  seal: Seal;
  transfer?: (source: Opened, username: string) => Promise<File>;
};
export const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const hash = /^[a-f0-9]{64}$/;
export const blockSize = 1024 * 1024;
export const clean = (s: string) =>
  typeof s === "string" &&
  s.trim().length > 0 &&
  s.length <= 200 &&
  !/[\x00-\x1f/\\]/.test(s) &&
  s !== "." &&
  s !== "..";
export function valid(e: Entry) {
  return (
    !!e &&
    (e.moveRevision===undefined || (Number.isSafeInteger(e.moveRevision) && e.moveRevision>0)) &&
    (e.alias === undefined || (clean(e.alias) && Number.isSafeInteger(e.nameRevision) && e.nameRevision! > 0)) &&
    (!e.basis ||
      (uuid.test(e.basis.id) &&
        hash.test(e.basis.sha) &&
        [e.basis.claim, e.basis.owner, e.basis.pulse].every(
          (s) => s === null || (typeof s === "string" && s.length <= 256),
        ))) &&
    (e.kind === "note"
      ? !!e.basis && uuid.test(e.parent) && !!e.room && uuid.test(e.room) && !e.previous
      : !e.room) &&
    uuid.test(e.id) &&
    (!e.parent || uuid.test(e.parent)) &&
    e.parent !== e.id &&
    clean(e.name) &&
    clean(e.filename) &&
    typeof e.mime === "string" &&
    e.mime.length <= 160 &&
    ["folder", "file", "link", "document", "note"].includes(e.kind) &&
    hash.test(e.sha) &&
    (!e.previous || hash.test(e.previous)) &&
    Number.isSafeInteger(e.size) &&
    e.size > 0 &&
    Number.isSafeInteger(e.at)
  );
}
export function descendants(root: string, items: Entry[]) {
  const found = new Set([root]),
    children = new Map<string, string[]>();
  for (const e of items) {
    const list = children.get(e.parent) ?? [];
    list.push(e.id);
    children.set(e.parent, list);
  }
  for (const id of found) for (const child of children.get(id) ?? []) found.add(child);
  return found;
}
export function heads(entries: Entry[]) {
  const prev = new Set(entries.map((e) => e.id + e.previous));
  return entries.filter((e) => !prev.has(e.id + e.sha));
}
export function address(text: string) {
  const url = new URL(text);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
    throw Error("Use a web address without a password.");
  return url.href;
}
export function revision(e: Pick<Entry, "id" | "kind" | "previous" | "basis" | "room">, body: string) {
  return JSON.stringify({
    schema: "receiz.drive.content.v1",
    item: e.id,
    kind: e.kind,
    predecessor: e.previous,
    basis: e.basis,
    room: e.room,
    body,
  });
}
export async function content(e: Entry, payload: Blob) {
  if (e.kind === "file") return "";
  const raw = await payload.text(),
    data = JSON.parse(raw);
  if (typeof data.body !== "string" || revision(e, data.body) !== raw)
    throw Error("This revision does not match its sealed source.");
  return e.kind === "link" ? address(data.body) : (data.body as string);
}
// Check each predecessor once for a complete export or restore. Multiple
// successors of the same predecessor remain separate verified branches.
export function checkLineages(entries: Entry[]) {
  const index = new Map(entries.map(e => [e.id + e.sha, e]));
  const complete = new Set<Entry>();
  for (const entry of entries) {
    let cursor = entry;
    const branch = new Set<Entry>();
    while (!complete.has(cursor)) {
      if (branch.has(cursor)) throw Error("Missing earlier proof.");
      branch.add(cursor);
      if (!cursor.previous) break;
      const previous = index.get(cursor.id + cursor.previous);
      if (!previous) throw Error("Missing earlier proof.");
      cursor = previous;
    }
    for (const e of branch) complete.add(e);
  }
}
export function lineage(row: Entry, all: Entry[]) {
  const byHash = new Map(all.filter((e) => e.id === row.id).map((e) => [e.sha, e]));
  const list = [row];
  while (row.previous) {
    const before = byHash.get(row.previous);
    if (!before || list.length >= byHash.size) throw Error("Missing earlier proof.");
    list.push(before);
    row = before;
  }
  return list;
}
export function toBase64(buffer: ArrayBuffer) {
  let text = "";
  const a = new Uint8Array(buffer);
  for (let i = 0; i < a.length; i += 16384) text += String.fromCharCode(...a.subarray(i, i + 16384));
  return btoa(text);
}
export function fromBase64(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
export async function digest(b: Blob) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await b.arrayBuffer())), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
