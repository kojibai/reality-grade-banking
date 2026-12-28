import { driveQr } from "./driveQr";
import { shareLink } from "./navigation";
import { textPreview } from "./FilePreview";
import { clearedPlacement } from "./model";
import {
  address,
  digest,
  blockSize,
  clean,
  content,
  descendants,
  fromBase64,
  heads,
  checkLineages,
  revision,
  toBase64,
  valid,
  uuid,
  type Options,
  type AdmittedFile,
  type Citation,
  type Catalog,
  type Entry,
  type Grant,
  type Host,
  type Kind,
  type Opened,
} from "./model";
type Row = { delivery?: string; presentation?: AdmittedFile; placement?: number; copy?: boolean; key: string; uid: string; entry: Entry; ref?: string; pending?: boolean };
// One owner projection in the same uid scan and transaction as the placements.
// It describes outgoing links only. It can never admit a shared read.
type SavedImage = { key: string; uid: string; image: {
  selection: string; ref: string; sha: string; presentation?: AdmittedFile;
} };
type Sharing = { key: string; uid: string; grants: Grant[]; complete: boolean };
function sameLink(a: Grant, b: Grant) {
  if (a === b) return true;
  const keys = Object.keys(a) as (keyof Grant)[];
  return keys.length === Object.keys(b).length && keys.every(key => {
    const x = a[key], y = b[key];
    return x === y || (Array.isArray(x) && Array.isArray(y) &&
      x.length === y.length && x.every((value, i) => value === y[i]));
  });
}
let db: Promise<IDBDatabase> | undefined;
async function index() {
  return (db ??= new Promise<IDBDatabase>((yes, no) => {
    const req = indexedDB.open("receiz-drive-placements-v1", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("placements", { keyPath: "key" }).createIndex("uid", "uid");
    req.onsuccess = () => {
      req.result.onversionchange = () => {
        req.result.close();
        db = undefined;
      };
      yes(req.result);
    };
    req.onerror = () => no(req.error);
  }).catch((e) => {
    db = undefined;
    throw e;
  }));
}
async function read(uid: string) {
  const store = (await index()).transaction("placements").objectStore("placements");
  return new Promise<(Row | Sharing | SavedImage)[]>((yes, no) => {
    const r = store.index("uid").getAll(uid);
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
  });
}
async function write(values: (Row | Sharing | SavedImage)[]) {
  const tx = (await index()).transaction("placements", "readwrite");
  for (const value of values) tx.objectStore("placements").put(value);
  await new Promise<void>((yes, no) => {
    tx.oncomplete = () => yes();
    tx.onabort = () => no(tx.error);
  });
}
export const format = (bytes: number) =>
  bytes >= 1048576
    ? (bytes / 1048576).toFixed(1) + " MB"
    : bytes >= 1024
      ? Math.ceil(bytes / 1024) + " KB"
      : bytes + " B";
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
type Presentation = { original: Opened; body: string; html?: string; text?: string };
type Opening = {
  work: Promise<Opened>;
  size: number;
  complete?: boolean;
  view?: { binding: string; work: Promise<Presentation>; ready?: Presentation };
};

export function createDrive(host: Host, share: string, update: () => void) {
  const { uid } = host,
    rows = new Map<string, Row>(),
    opened = new Map<string, Opening>(),
    sending = new Map<string, Promise<void>>();
  let incoming: Grant[] = [],
    grants: Grant[] = [],
    grant: Grant | undefined,
    active = true;
  const check = () => {
    if (!active) throw Error("Account changed.");
  };
  const key = (e: Entry) => uid + "/" + e.id + "/" + e.sha;
  const scope = uid + "/" + share;
  const draftKey = (k: string) => "draft/" + share + "/" + k;
  const persist = (r: Row) => write([share && !r.copy ? { ...r, uid: scope, key: draftKey(r.key) } : r]);
  // A retained reference cannot create a row or confer access. Only attach it
  // to the identical item returned under this account and share's current grant.
  const retained = new Map<string, Row>();
  function attachReference(row: Row) {
    const saved = retained.get(row.key);
    if (!saved) return;
    retained.delete(row.key);
    const a = saved.entry, b = row.entry;
    if (a.size === b.size && a.filename === b.filename && a.mime === b.mime && a.kind === b.kind && !row.ref) {
      row.delivery = saved.delivery;
      row.ref = saved.ref;
      row.presentation = saved.presentation;
    }
  }
  const imageKey = "image/" + scope;
  let savedImage: SavedImage["image"] | undefined;
  const sharingKey = "sharing/" + uid;
  let sharingKnown = false, sharingDirty = false;
  function selectLinks(next: Grant[], complete = sharingKnown) {
    if (share || !uid) return;
    if (complete === sharingKnown && next.length === grants.length &&
        next.every((g,i) => sameLink(g, grants[i]))) return;
    grants = next;
    sharingKnown = complete;
    sharingDirty = true;
  }
  async function retain(changed: Row[] = []) {
    if (!sharingDirty) {
      if (changed.length) await write(changed);
      return;
    }
    sharingDirty = false;
    try {
      await write([...changed, { key: sharingKey, uid, grants, complete: sharingKnown }]);
    } catch (error) {
      sharingDirty = true;
      throw error;
    }
  }
  function changeLinks(next: Grant[]) {
    selectLinks(next);
    update();
    return retain();
  }
  function drafts() {
    const locals = [...rows.values()].filter((r) => r.pending && !r.copy);
    if (share) return locals.map((r) => r.entry);
    if (!locals.length) return [];
    const children = new Map<string, Row[]>();
    const published = new Set<string>();
    for (const r of rows.values()) {
      const predecessor = r.entry.id + r.entry.previous;
      if (!r.pending) published.add(predecessor);
      else {
        const list = children.get(predecessor) ?? [];
        list.push(r);
        children.set(predecessor, list);
      }
    }
    const separate = new Set(
      locals.filter((r) => r.entry.previous && published.has(r.entry.id + r.entry.previous)),
    );
    for (const r of separate)
      for (const next of children.get(r.entry.id + r.entry.sha) ?? []) separate.add(next);
    return [...separate].map((r) => r.entry);
  }
  const placements = new Map<string, number>();
  const allEntries = () => Array.from(rows.values(), r => r.entry);
  function filing() {
    const all = allEntries();
    const hidden = new Set<string>(), cleared = new Set<string>();
    const children = new Map<string, string[]>();
    for (const [id, version] of placements) if (version % 2) { hidden.add(id); if (version === clearedPlacement) cleared.add(id); }
    if (!hidden.size) return { active: all, trash: [] as Entry[], cleared };
    for (const e of all) {
      const group = children.get(e.parent) ?? [];
      group.push(e.id);
      children.set(e.parent, group);
    }
    for (const id of hidden) for (const child of children.get(id) ?? []) hidden.add(child);
    for (const id of cleared) for (const child of children.get(id) ?? []) cleared.add(child);
    return {
      active: all.filter(e => !hidden.has(e.id)),
      cleared,
      trash: heads(all.filter(e => hidden.has(e.id) && !cleared.has(e.id) && !hidden.has(e.parent))),
    };
  }
  const entries = () => filing().active;
  function observe(id: string, version: number) {
    if (Number.isSafeInteger(version) && version > (placements.get(id) ?? 0)) placements.set(id, version);
  }
  async function rename(e: Entry, input: string) {
    check();
    if (share || !uid || !rows.has(key(e)) || e.kind === "note") throw Error("Open your own Drive.");
    let name = input.trim();
    if (!clean(name)) throw Error("Choose a name without slashes.");
    const extension = e.kind === "file" || e.kind === "document" ? e.name.match(/\.[^.]+$/)?.[0] : "";
    if (extension && !name.endsWith(extension)) name += extension;
    if (!clean(name)) throw Error("Choose a shorter name.");
    if (name === (e.alias ?? e.name)) return;
    await flush(new Set([e.id]));
    const revision = e.nameRevision ?? 0;
    const result = await send({op:"rename", id:e.id, name, revision});
    if (result.revision !== revision + 1 || result.name !== name) throw Error("Check for changes in Drive.");
    await merge(allEntries().filter(item => item.id === e.id).map(item =>
      ({...item, alias:name, nameRevision:result.revision})));
  }
  async function relocate(e:Entry, parent:string, confirmShared=false):Promise<boolean> {
    check();
    if (share || !uid || !rows.has(key(e)) || e.kind==="note") throw Error("Open your own Drive.");
    const branch=descendants(e.id,entries());
    if (branch.has(parent)) throw Error("Choose a folder outside this one.");
    if (parent===e.parent) return true;
    await flush(new Set([e.id,parent]));
    const result=await send({op:"relocate", id:e.id, parent, revision:e.moveRevision??0, confirmShared});
    if (result.confirmShared) return false;
    if (!Number.isSafeInteger(result.revision) || result.parent!==parent) throw Error("Check for changes in Drive.");
    selectLinks(grants.map(g=>{
      if(branch.has(g.root)) return g;
      if(g.items.includes(parent) && g.live && !e.privateInFolder && !e.readOnly) return g;
      return {...g,items:g.items.filter(id=>!branch.has(id))};
    }));
    await merge(allEntries().filter(item=>item.id===e.id).map(item=>({...item,parent,moveRevision:result.revision})));
    // Read back the exact scope, including private exclusions inside a moved folder.
    void pull().catch(()=>{});
    return true;
  }
  async function move(e: Entry, restore: boolean) {
    check();
    if (share || !uid || !rows.has(key(e)) || e.kind === "note") throw Error("Open your own Drive.");
    const revision = placements.get(e.id) ?? 0;
    if (revision === clearedPlacement || Boolean(revision % 2) !== restore) throw Error("Check for changes in Drive.");
    await flush(new Set([e.id]));
    const result = await send({ op: restore ? "restore" : "trash", id: e.id, revision });
    if (result.revision !== revision + 1) throw Error("Check for changes in Drive.");
    const branch = descendants(e.id, allEntries());
    selectLinks(grants.filter(g => !branch.has(g.root)).map(g => ({ ...g, items: g.items.filter(id => !branch.has(id)) })));
    attempted = undefined;
    await merge([], { [e.id]: result.revision });
  }
  // Bind the confirmation to the exact visible roots and odd revisions.
  // Never clear an item that was restored and trashed again during review.
  function trashSelection(items: Entry[]) {
    return [...new Set(items.map(item=>item.id))].map(id=>({id, revision:placements.get(id) ?? 0}));
  }
  async function emptyTrash(items: ReturnType<typeof trashSelection>) {
    check();
    if (share || !uid) throw Error("Open your own Drive.");
    const visible = new Set(filing().trash.map(item=>item.id));
    if (items.some(({id,revision})=>!visible.has(id)||placements.get(id)!==revision))
      throw Error("Trash changed. Review it again.");
    for (let i=0;i<items.length;i+=100) {
      const batch=items.slice(i,i+100);
      const result=await send({op:"emptyTrash",items:batch});
      if(!batch.every(({id})=>result.placements?.[id]===clearedPlacement))
        throw Error("Check for changes in Drive.");
      await merge([],Object.fromEntries(batch.map(({id})=>[id,clearedPlacement])));
    }
  }
  const send = async (body: Record<string, unknown>) => {
    check();
    const r = await host.request({ share, ...body, uid });
    check();
    if (!r.ok)
      throw Error(
        r.status === 409
          ? "Another version was saved. Your copy is still on this device."
          : r.status === 401 || r.status === 403 || r.status === 404
            ? "Open this link with the invited Receiz ID."
            : "Could not reach Drive. Try again.",
      );
    return r.json();
  };
  function completed(slot: Opening) {
    slot.complete = true;
    if (opened.size <= 12) return;
    // Keep a small shared folder together within the existing 64 MiB image
    // capacity. Large collections still evict completed, least-recently-used files.
    let bytes = 0;
    if (share) for (const item of opened.values()) bytes += item.size;
    for (const [sha, entry] of opened) {
      if (opened.size <= 12 || (share && opened.size <= 128 && bytes <= 64 * blockSize)) break;
      if (entry.complete && entry !== slot) {
        opened.delete(sha);
        bytes -= entry.size;
      }
    }
  }
  const remember = (e: Entry, work: Promise<Opened>) => {
    const slot: Opening = { work, size: e.size };
    opened.set(e.sha, slot);
    // Evict resolved entries only. An active read must always be joinable.
    void work.then(() => {
      if (opened.get(e.sha) !== slot) return;
      completed(slot);
    }, () => {
      if (opened.get(e.sha) === slot) opened.delete(e.sha);
    });
    return work;
  };
  function open(e: Entry) {
    check();
    if (!rows.has(key(e))) throw Error("Missing item.");
    const prior = opened.get(e.sha);
    if (prior) {
      opened.delete(e.sha);
      opened.set(e.sha, prior);
      return prior.work;
    }
    return (
      remember(
        e,
        (async () => {
          const native = import("./native");
          const r = rows.get(key(e));
          if (!r) throw Error("Missing item.");
          if (share && !uid) await restoring?.catch(() => {});
          check();
          if (r.ref) {
            const found = await (await native).held(r.ref, e.sha, share && e.kind === "file" ? r.presentation : undefined);
            if (found) return found;
          }
          const material = share && !e.historyHead && (e.kind === "file" || e.kind === "folder" || e.kind === "link");
          if (material && r.delivery) {
            const reader = await native;
            const local = await reader.readDelivery(r.delivery, e.size, e.filename, e.mime).catch(() => null);
            if (local) {
              const held = await reader.sharedMaterial(local, e.sha);
              if (held) return held;
            }
          }
          // Join verification code and bounded part reads; never publish a partial object.
          const chunks: BlobPart[] = [];
          let next = 0;
          async function readParts() {
            while (next * blockSize < e.size) {
              const part = next++;
              const result = await send({ op: "read", room: e.room, part, sha: e.sha, id: e.id });
              chunks[part] = fromBase64(result.data).buffer;
            }
          }
          await Promise.all([native, ...Array.from({length: Math.min(4, Math.ceil(e.size / blockSize))}, readParts)]);
          const file = new File(chunks, e.filename, { type: e.mime });
          if (file.size !== e.size) throw Error("Incomplete original.");
          const reader = await native;
          if (material) {
            const view = await reader.sharedMaterial(file, e.sha);
            if (view) {
              check();
              if (!rows.has(key(e))) throw Error("Missing item.");
              if (grant?.download) void reader.retainDelivery(file).then(delivery => {
                const current = rows.get(key(e));
                if (!current || current.pending || current.ref) return;
                current.delivery = delivery;
                return persist(current);
              }).catch(() => { /* The in-memory original remains available. */ });
              return view;
            }
          }
          const result = await reader.admit(file, e.sha);
          check();
          const current = rows.get(key(e));
          if (!current) throw Error("Missing item.");
          current.ref = result.reference;
          if (share && e.kind === "file") current.presentation = result.presentation;
          if (!share) await write([current]);
          else if (grant?.download) {
            // Native admission already retained both blobs. A placement write
            // only preserves the locator, and never delays a ready preview.
            void persist(current).catch(() => { /* Keep the admitted session usable. */ });
          }
          return result.opened;
        })(),
      )
    );
  }
  // The verified bytes belong to the digest. A decoded revision also
  // belongs to its exact placement, predecessor, citation and room.
  const binding = (e: Entry) => e.kind === "file" ? "file" : revision(e, "");
  function presented(e: Entry) {
    if (!active || !rows.has(key(e))) return;
    const view = opened.get(e.sha)?.view;
    return view?.binding === binding(e) ? view.ready : undefined;
  }
  async function present(e: Entry): Promise<Presentation> {
    const source = open(e);
    const slot = opened.get(e.sha)!;
    const coordinate = binding(e);
    if (slot.view?.binding === coordinate) return slot.view.work;
    const view: NonNullable<Opening["view"]> = {
      binding: coordinate,
      work: source.then(async original => {
        const body = e.kind === "file" ? "" : await content(e, original.payload);
        const html = e.kind === "file" && (/\.html?$/i.test(original.name) || /^text\/html\b/.test(original.type))
          ? await original.payload.text() : undefined;
        const text = share && e.kind === "file" && html === undefined ? await textPreview(original) : undefined;
        check();
        if (!rows.has(key(e))) throw Error("Missing item.");
        return view.ready = { original, body, html, text };
      }),
    };
    slot.view = view;
    void view.work.catch(() => { if (slot.view === view) delete slot.view; });
    return view.work;
  }
  function publish(r: Row, catalog = rows): Promise<void> {
    if (!r.pending) return Promise.resolve();
    const prior = sending.get(r.key);
    if (prior) return prior;
    const task = (async () => {
      const e = r.entry;
      const dep = e.previous
        ? catalog.get(uid + "/" + e.id + "/" + e.previous)
        : e.parent
          ? [...catalog.values()].find((x) => x.entry.id === e.parent)
          : null;
      if (dep?.pending) await publish(dep, catalog);
      if (e.basis && !e.previous) {
        const source = catalog.get(uid + "/" + e.basis.id + "/" + e.basis.sha);
        if (source?.pending) await publish(source, catalog);
      }
      const { file } = await open(e);
      if (e.size > 512 * blockSize) throw Error("This file exceeds the transfer limit.");
      for (let part = 0; part * blockSize < file.size; part++) {
        const data = toBase64(await file.slice(part * blockSize, (part + 1) * blockSize).arrayBuffer());
        await send({ op: "chunk", share: r.copy ? "" : share, sha: e.sha, part, data });
      }
      const result = await send({ op: "save", sha: e.sha, entry: e, share: r.copy ? "" : share });
      check();
      if (result.entry.sha !== e.sha) throw Error("Source mismatch.");
      const done = {
        ...r,
        entry: { ...result.entry, ...(share ? {parent:e.parent} : {}),
          ...(e.alias ? {alias:e.alias, nameRevision:e.nameRevision} : {}) },
        pending: false,
      };
      if (!share && !e.previous && e.parent && !e.privateInFolder && !e.readOnly && e.kind !== "note")
        selectLinks(grants.map(g => g.live && g.items.includes(e.parent) && !g.items.includes(e.id)
          ? {...g, items:[...g.items, e.id]} : g));
      if (share) await persist(done);
      else await retain([done]);
      catalog.set(r.key, done);
      if (catalog === rows) update();
    })().finally(() => sending.delete(r.key));
    sending.set(r.key, task);
    return task;
  }
  async function flush(filter?: Set<string>) {
    let failed: unknown;
    for (const r of [...rows.values()])
      if (r.pending && (!filter || filter.has(r.entry.id))) {
        try {
          await publish(r);
        } catch (e) {
          failed = e;
          if (!navigator.onLine) break;
        }
      }
    if (failed) throw failed;
  }
  let stamp = "", firstStamp = "";
  let refreshing: Promise<void> | undefined;
  function changes() {
    return refreshing ??= refresh().finally(() => { refreshing = undefined; });
  }
  async function refresh() {
    const result = await send({ op: "changes", stamp, ...(firstStamp ? {firstStamp} : {}) });
    check();
    if (result.grant) grant = result.grant;
    if (result.entries) await merge(result.entries, result.placements);
    if (firstStamp) {
      firstStamp = "";
      update();
    }
    stamp = result.stamp;
  }
  // A shortcut uses the existing incoming grants. It conveys no copy or
  // download rights, and opening it still requires current access.
  let linking: Grant | undefined;
  async function pin(item: Grant) {
    check();
    if (share || !uid) throw Error("Open your own Drive.");
    if (incoming.some(g => g.id === item.id) || grants.some(g => g.id === item.id)) return;
    linking = item;
    update();
    try {
      const result = await send({op:"pin", share:item.id});
      if (!result.own) incoming = [item, ...incoming.filter(g => g.id !== item.id)];
    } finally {
      if (linking === item) linking = undefined;
      if (active) update();
    }
  }
  async function pull(previous = incoming) {
    const before = grants;
    const data = (await send({ op: "index", ...(share ? {firstFolder:true} : {}) })) as
      Catalog & { grant?: Grant; placements?: Record<string, number>; stamp?: string; firstStamp?: string };
    check();
    grant = data.grant;
    if (!share && Array.isArray(data.grants)) {
      // An index already in flight cannot undo a creation, edit or revocation.
      let next = data.grants;
      if (before !== grants) {
        const prior = new Map(before.map(g => [g.id, g]));
        const current = new Map(grants.map(g => [g.id, g]));
        next = [
          ...next.filter(g => prior.get(g.id) === current.get(g.id)),
          ...grants.filter(g => prior.get(g.id) !== g),
        ];
      }
      selectLinks(next, true);
    }
    // An older index response must not drop a shortcut saved during the read.
    const delivered = data.incoming || [];
    if (previous === incoming) incoming = delivered;
    else {
      const known = new Set([...previous, ...delivered].map(item => item.id));
      incoming = [...incoming.filter(item => !known.has(item.id)), ...delivered];
    }
    stamp = data.stamp ?? "";
    firstStamp = data.firstStamp ?? "";
    await merge(data.entries, data.placements);
    if (firstStamp) void changes().catch(() => { /* Retried by live refresh or the next folder action. */ });
  }
  async function merge(entries: Entry[], revisions?: Record<string, number>) {
    if (share && grant) {
      const permitted = new Set(grant.items);
      for (const [k, r] of rows) {
        if (!r.pending && !permitted.has(r.entry.kind === "note" ? r.entry.parent : r.entry.id)) {
          rows.delete(k);
          opened.delete(r.entry.sha);
        }
      }
    }
    const changed: Row[] = [], deliveredDrafts: Row[] = [];
    for (const e of entries) {
      if (!valid(e)) throw Error("Drive could not read a placement.");
      const k = key(e),
        old = rows.get(k);
      if (!old || old.pending || (e.nameRevision ?? 0) > (old.entry.nameRevision ?? 0) ||
          (e.moveRevision??0) > (old.entry.moveRevision??0)) {
        const entry = {...e};
        if (old && (old.entry.nameRevision??0) > (e.nameRevision??0))
          Object.assign(entry,{alias:old.entry.alias,nameRevision:old.entry.nameRevision});
        if (old && (old.entry.moveRevision??0) > (e.moveRevision??0))
          Object.assign(entry,{parent:old.entry.parent,moveRevision:old.entry.moveRevision});
        const row = { ...old, uid, key: k, entry, pending: false };
        if (share) attachReference(row);
        if (share && uid && old?.pending && row.ref) deliveredDrafts.push(row);
        rows.set(k, row);
        changed.push(row);
      }
    }
    if (!share && revisions) {
      for (const [id, version] of Object.entries(revisions)) observe(id, version);
      if (placements.size) for (const r of rows.values()) {
        const version = placements.get(r.entry.id);
        if (version && r.placement !== version) {
          r.placement = version;
          if (version % 2) opened.delete(r.entry.sha);
          changed.push(r);
        }
      }
    }
    update();
    if (!share) await retain(changed);
    for (const r of deliveredDrafts) await persist(r);
  }
  let restoring: Promise<void> | undefined;
  function restoreRows(){
    return restoring ??= readRows().catch(error=>{restoring=undefined;throw error;});
  }
  async function readRows() {
    if (share) {
      for (const r of await read(scope)) {
        if ("image" in r && r.uid === scope && r.key === imageKey) savedImage = r.image;
        if (!("entry" in r) || r.uid !== scope || (!r.ref && !r.delivery) || !valid(r.entry) || r.key !== draftKey(key(r.entry)))
          continue;
        const k = key(r.entry);
        if (r.pending) {
          if (uid && r.ref && !rows.has(k)) rows.set(k, { ...r, uid, key: k });
        } else {
          retained.set(k, r);
          const current = rows.get(k);
          if (current) attachReference(current);
        }
      }
      check();
      if (uid) update();
    }
    if (!share && uid) {
      for (const r of await read(uid)) {
        if (r.uid !== uid) continue;
        if ("grants" in r) {
          if (r.key === sharingKey && Array.isArray(r.grants) &&
              r.grants.every(g => g && uuid.test(g.id) && uuid.test(g.root) &&
                ["view","edit","public"].includes(g.access) && Array.isArray(g.items))) {
            grants = r.grants;
            sharingKnown = r.complete === true;
          }
        } else if ("entry" in r && valid(r.entry) && key(r.entry) === r.key) {
          rows.set(r.key, r);
          if (r.placement) observe(r.entry.id, r.placement);
        }
      }
      check();
      update();
    }
  }
  let starting: Promise<void> | undefined;
  function start(){
    return starting ??= reconcile().finally(()=>{starting=undefined;});
  }
  async function reconcile(){
    // A tap can save a shortcut while IndexedDB is opening, before the
    // initial catalog request even starts.
    const previous = incoming;
    if (share && !uid) {
      // A guest listing never waits for local storage.
      void restoreRows().catch(() => {});
    } else await restoreRows();
    if (uid || share) {
      await pull(previous);
      await flush();
    }
  }
  async function add(
    kind: Kind,
    name: string,
    parent: string,
    body: string | File,
    prior?: Entry,
    proofOnly = false,
    basis = prior?.basis,
    room?: string,
    privateInFolder = false,
  ) {
    check();
    if (
      !uid ||
      prior?.readOnly ||
      (share && (kind === "note" ? !grant?.discussion : prior ? grant?.access !== "edit" :
        !(grant?.canAdd && kind === "file" && parent === grant.root)))
    )
      throw Error("View only.");
    if (!clean(name)) throw Error("Choose a name without slashes.");
    if (prior && prior.kind !== "document" && prior.kind !== "file")
      throw Error("Open a Drive document to edit it.");
    const id = prior?.id || crypto.randomUUID(),
      previous = prior?.sha || "";
    if (kind === "link") body = address(String(body));
    const previousSource = prior ? await open(prior) : undefined;
    if (prior && previousSource) {
      if (previousSource.sha !== previous) throw Error("Previous source mismatch.");
      if (prior.kind === "document" && (await content(prior, previousSource.payload)) === body) return prior;
    }
    const input =
      body instanceof File
        ? body
        : new File([revision({ id, kind, previous, basis, room }, body)], name + ".json", {
            type: "application/json",
          });
    const native = await import("./native");
    const { reference, opened: source } =
      kind === "document"
        ? await native.admit(await native.sealDocument(input, host, id, previousSource))
        : await native.prepare(input, host.owner(), host.seal, proofOnly);
    check();
    const existing = entries().find((e) => e.sha === source.sha && e.parent === parent);
    if (existing) {
      if (privateInFolder && !existing.privateInFolder) throw Error("This file is already here. Exclude it from folder links in Share.");
      return existing;
    }
    const e: Entry = {
      id,
      basis,
      room,
      previous,
      parent,
      kind,
      name,
      ...(prior?.alias ? {alias:prior.alias,nameRevision:prior.nameRevision} : {}),
      ...(prior?.privateInFolder || (parent && privateInFolder) ? { privateInFolder: true } : {}),
      historyHead: source.historyHead,
      artifactId: source.artifactId,
      documentOwner: source.documentOwner,
      sha: source.sha,
      filename: source.file.name,
      mime: source.file.type,
      size: source.file.size,
      author: source.owner || "",
      at: Date.now(),
    };
    if (!valid(e)) throw Error("Could not file this proof.");
    const r = { key: key(e), uid, entry: e, ref: reference, pending: true };
    await persist(r);
    check();
    rows.set(r.key, r);
    remember(e, Promise.resolve(source));
    if (e.kind !== "folder" && e.size <= 512 * 1024) void present(e).catch(() => {});
    if (share) {
      update();
      try {
        await publish(r);
      } catch {
        throw Error("Saved on this device. Close the editor to review your local copy or retry delivery.");
      }
    } else update();
    return e;
  }
  async function cite(e: Entry): Promise<Citation> {
    const { sha, claim, owner, pulse } = await open(e);
    return { id: e.id, sha, claim, owner, pulse };
  }
  async function fork(e: Entry) {
    if (share || (e.readOnly && !e.reuse)) throw Error("A separate version is not permitted.");
    const s = await open(e);
    const { encode, fileType } = await import("./office");
    const type = fileType(s.name);
    if (e.kind !== "document" && (!type || s.payload.size > 12582912))
      throw Error("This file type is read only.");
    const body =
      e.kind === "document"
        ? await content(e, s.payload)
        : encode(type!, new Uint8Array(await s.payload.arrayBuffer()));
    return add(
      "document",
      "My version · " + e.name,
      e.readOnly ? "" : e.parent,
      body,
      undefined,
      false,
      await cite(e),
    );
  }
  async function postNote(e: Entry, room: string, text: string) {
    if (!text.trim() || text.length > 2000) throw Error("Enter a short note.");
    return add("note", "Note", e.id, text.trim(), undefined, false, await cite(e), room);
  }
  let attempted: { key: string; id: string } | undefined;
  async function retryMessage(id: string) {
    const result = await send({ op: "notify", share: id });
    if (!result.notified) throw Error("Message delivery could not be confirmed. Your link still works.");
  }
  async function shareWith(e: Entry, recipient: string, access: Grant["access"], options: Options = {}) {
    await flush(descendants(e.id, entries()));
    const key = JSON.stringify([e.id, recipient.trim().toLowerCase(), access, options]);
    if (attempted?.key !== key) attempted = { key, id: crypto.randomUUID() };
    const result = (await send({
      op: "share",
      id: e.id,
      recipient,
      access,
      ...options,
      operationId: attempted.id,
    })) as {
      grant: Grant;
      notified: boolean;
    };
    attempted = undefined;
    await changeLinks([...grants.filter((g) => g.id !== result.grant.id), result.grant]);
    return result;
  }
  async function contributors(link:Grant, mode:Grant["addMode"], people:string[]) {
    const result = await send({op:"contributors", share:link.id, mode, people, revision:link.addRevision ?? 0});
    await changeLinks(grants.map(g => g.id === link.id ? result.grant : g));
  }
  async function followFolder(id: string) {
    const result = await send({ op: "followFolder", share: id });
    await changeLinks(grants.map(g => g.id === id ? result.grant : g));
  }
  async function exclude(id: string) {
    await send({ op: "exclude", id });
    const branch = descendants(id, entries());
    await changeLinks(grants.map(g => branch.has(g.root) ? g : {...g, items:g.items.filter(item => !branch.has(item))}));
  }
  async function revoke(id: string) {
    const r = await host.request({ op: "revoke", uid, share: id });
    if (!r.ok) throw Error("Access could not be removed.");
    await changeLinks(grants.filter((g) => g.id !== id));
  }
  function selection(root?: Entry, portable = false) {
    if (share && (!root || !grant?.download || !grant.items.includes(root.id))) throw Error("This is view only.");
    const cleared = root ? null : filing().cleared;
    const all = root ? entries() : allEntries().filter(e=>!cleared?.has(e.id)),
      chosen = root ? descendants(root.id, all) : null;
    const selected = all.filter((e) => !chosen || (e.kind !== "note" && chosen.has(e.id)
      && (!share || (grant?.items.includes(e.id) && !rows.get(key(e))?.pending))));
    if (root && selected.some((e) => e.readOnly && !e.download))
      throw Error("This folder contains view-only items.");
    checkLineages(selected);
    const manifest = JSON.stringify({
        schema: "receiz.drive.export.v1",
        uid: portable ? "" : uid,
        ...(portable ? { sharedRoot: root!.id } : !root && placements.size ? { placements: Object.fromEntries([...placements].filter(([id])=>!cleared?.has(id))) } : {}),
        entries: selected.map(e => ({
          ...e,
          ...(e.id === root?.id ? {parent:""} : {}),
          ...(portable ? {readOnly:true, reuse:false, download:true} : {}),
        })),
      });
    return { selected, manifest };
  }
  async function archive(root?: Entry, portable = false, progress?: (message:string)=>void) {
    if (firstStamp) await changes();
    const { selected, manifest } = selection(root, portable);
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    const files = new Map<string, Entry>();
    for (const e of selected) {

      if (!files.has(e.sha)) {
        files.set(e.sha, e);
      }
    }
    const pending = [...files.values()].sort((a,b)=>b.size-a.size).values();
    let done = 0;
    async function collect() {
      for (const item of pending) {
        zip.file("originals/" + item.sha, (await open(item)).file);
        progress?.("Collected " + (++done) + " of " + files.size + " originals");
      }
    }
    await Promise.all(Array.from({length:4}, collect));
    zip.file("drive.json", manifest);
    return zip.generateAsync({ type: "uint8array", compression: "STORE" });
  }
  async function backup(root?: Entry, progress?: (message:string)=>void) {
    if (firstStamp) await changes();
    if (share && (!grant?.download || !root || root.id !== grant.root || grant.id !== share || !uuid.test(share))) throw Error("This is view only.");
    if (!share && root) throw Error("Open the shared link first.");
    check();
    if (!root) await restoreRows();
    else await restoring?.catch(() => {});
    // One fully inspected PNG per mounted Drive. Match the exact signed-in
    // owner, entries, names, filing revisions and admitted share scope.
    // The link is part of the sealed artwork. A pre-QR image cannot
    // satisfy this selection, even when all the embedded files match.
    const link = root ? shareLink(share) : undefined;
    const snapshot = () => JSON.stringify([link ?? host.owner(), grant, allEntries(), [...placements],
      share ? [...rows.values()].filter(r => r.pending).map(r => r.key) : []]);
    const key = snapshot();
    if (imageJob?.key === key) return imageJob.work;
    const work = (async () => {
      const fingerprint = root ? await digest(new Blob([key])) : "";
      if (root && savedImage?.selection === fingerprint) {
        const saved = savedImage;
        const native = await import("./native");
        const held = await native.held(saved.ref, saved.sha, saved.presentation);
        if (held) {
          // Match the actual carried selection. The local index is only a locator.
          const zip = await native.archiveContents(new Uint8Array(await held.payload.arrayBuffer()));
          check();
          if (key !== snapshot() || new TextDecoder().decode(zip.get("drive.json")) !== selection(root,true).manifest)
            throw Error("Drive changed. Open the image again for the latest version.");
          return new File([held.file], (root.alias ?? root.name) + ".png", {type:"image/png"});
        }
      }
      const {file, source} = await renderImage(root, link, progress);
      check();
      if (key !== snapshot()) throw Error("Drive changed. Open the image again for the latest version.");
      if (source) {
        savedImage = {selection:fingerprint, ref:source.reference, sha:source.opened.sha, presentation:source.presentation};
        await write([{key:imageKey, uid:scope, image:savedImage}]).catch(() => { /* Keep the inspected PNG available. */ });
      }
      return file;
    })();
    imageJob = {key, work};
    void work.catch(() => { if (imageJob?.work === work) imageJob = undefined; });
    return work;
  }
  let imageJob: {key:string; work:Promise<File>} | undefined;
  async function renderImage(root:Entry|undefined, link:string|undefined, progress?:(message:string)=>void) {
    const nativeModule = import("./native");
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const c = canvas.getContext("2d")!;
    const sky = c.createRadialGradient(515,310,50,540,480,820);
    sky.addColorStop(0, "#264976");
    sky.addColorStop(.6, "#10233f");
    sky.addColorStop(1, "#061324");
    c.fillStyle = sky;
    c.fillRect(0, 0, 1080, 1080);
    c.lineWidth=2;
    c.strokeStyle="#badbff55";
    c.beginPath();
    c.roundRect(32,32,1016,1016,65);
    c.stroke();
    c.textAlign="center";
    c.fillStyle="#b4d8ff";
    c.font="600 30px system-ui";
    c.fillText(host.brand.toUpperCase().split("").join(" ") + "   /   D R I V E",540,125);
    const icon = new Image();
    icon.src = "/drive-assets/studio.webp";
    // Fetch the illustration alongside the files. Optional art cannot
    // hold back recovery when the device is offline.
    void icon.decode().catch(() => {});
    const [native, bytes, qr] = await Promise.all([nativeModule, archive(root, !!share, progress), link ? driveQr(link) : undefined]);
    if (icon.complete && icon.naturalWidth) c.drawImage(icon, 160, 140, 760, 505);
    else {
      c.fillStyle = "#93dcf3";
      c.font = "bold 84px system-ui";
      c.textAlign = "center";
      c.fillText(host.brand, 540, 470);
    }
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.font = "80px Georgia";
    const title = root?.alias || root?.name || "My Drive";
    let size=80;
    while (size > 46 && c.measureText(title).width > 900) c.font = (--size) + "px Georgia";
    const chars=Array.from(title);
    while (chars.length && c.measureText(chars.join("")+"…").width > 900) chars.pop();
    c.fillText(chars.join("") + (chars.length < Array.from(title).length ? "…" : ""), 540, 737);
    c.fillStyle="#c5defb";
    c.font = "32px system-ui";
    const count = entries().filter(e => !share || (grant?.items.includes(e.id) && !rows.get(key(e))?.pending));
    const n = heads(count).length;
    c.fillText(n + (n===1 ? " item" : " items") + "   ·   " + count.length + (count.length===1 ? " proof" : " proofs"), 540, 815);
    c.fillStyle="#9cdddb";
    c.font="600 30px system-ui";
    c.fillText("Files embedded in this PNG",540,907);
    c.fillStyle="#b4d8ff";
    c.font="600 20px system-ui";
    c.fillText("S E A L E D    /    P N G",540,965);
    if (qr) {
      const x = canvas.width - 74 - qr.naturalWidth;
      c.drawImage(qr, x, canvas.height - 106 - qr.naturalHeight);
      c.font="500 20px system-ui";
      c.fillText("Scan to open",x + qr.naturalWidth / 2,997);
    }
    const art = await new Promise<Blob>((yes, no) =>
      canvas.toBlob((b) => (b ? yes(b) : no(Error("Image export failed.")))),
    );
    const png = native.pack(new Uint8Array(await art.arrayBuffer()), bytes);
    progress?.("Sealing Drive image…");
    check();
    if (root) {
      // Device-sealed envelope, no identity claim over the sender's originals.
      const sealed = await host.seal({fileBytes:png,filename:"Drive.png",mime:"image/png",
        options:{requirePng:true,forceBundleEnvelope:false}}) as {artifactBytes:Uint8Array; kind:string};
      if (sealed.kind !== "png") throw Error("This device could not seal a Drive image.");
      const file = new File([new Uint8Array(sealed.artifactBytes)],"Drive.png",{type:"image/png"});
      const source = await native.admit(file);
      await inspect(source.opened, false, root.id);
      check();
      return {file:new File([file], (root.alias ?? root.name) + ".png", {type:"image/png"}), source};
    }
    const proof = await native.prepare(
      new File([new Uint8Array(png)], "Drive.png", { type: "image/png" }),
      host.owner(),
      host.seal,
      false,
      true,
    );
    await inspect(proof.opened, false);
    check();
    return {file:new File([proof.opened.file], "Drive.png", {type:"image/png"}), source:undefined};
  }
  async function inspect(image: Opened, restore: boolean | "select", expectedRoot?: string) {
    const native = await import("./native");
    const zip = await native.archiveContents(new Uint8Array(await image.payload.arrayBuffer()));
    const snapshot = JSON.parse(new TextDecoder().decode(zip.get("drive.json")));
    const all: Entry[] = snapshot.entries;
    const portable = snapshot.uid === "" && typeof snapshot.sharedRoot === "string";
    if (!portable && restore && image.owner !== host.owner()) throw Error("Open the identity that created this Drive image.");
    if (
      snapshot.schema !== "receiz.drive.export.v1" ||
      (!portable && snapshot.uid !== uid) ||
      (expectedRoot && (!portable || snapshot.sharedRoot !== expectedRoot)) ||
      !Array.isArray(all) ||
      !all.every(valid)
    )
      throw Error("Use the same account and the original Drive image.");
    if (portable) {
      const branch = descendants(snapshot.sharedRoot, all);
      if (!all.some(e=>e.id===snapshot.sharedRoot && !e.parent) ||
        all.some(e => e.kind==="note" || !branch.has(e.id) || e.readOnly !== true || e.reuse || !e.download))
        throw Error("Incomplete shared folder.");
    }
    const occupied = new Set(allEntries().map(e=>e.id));
    const staged: Row[] = [];
    const folders = new Map(all.filter((e) => e.kind === "folder").map((e) => [e.id, e.parent]));
    for (const id of folders.keys()) {
      let path = id;
      const visited = new Set<string>();
      while (path) {
        if (visited.has(path)) throw Error("Circular folder.");
        visited.add(path);
        path = folders.get(path) || "";
      }
    }
    checkLineages(all);
    const ids = new Set(all.map(e => e.id));
    const verified = new Map<string, Blob>();
    for (const e of all) {
      if (e.parent && !(e.kind === "note" ? ids : folders).has(e.parent))
        throw Error("Missing folder.");
      const bytes = zip.get("originals/" + e.sha);
      if (!bytes) throw Error("Missing original.");
      const prior = verified.get(e.sha);
      const blob = prior ?? new Blob([new Uint8Array(bytes)]);
      if (blob.size !== e.size || (!prior && (await digest(blob)) !== e.sha)) throw Error("Incomplete image.");
      verified.set(e.sha, blob);
      if (restore !== true || rows.get(key(e))?.ref) continue;
      if (portable && occupied.has(e.id)) throw Error("This folder already has a different version in Drive.");
      const s = await native.admit(new File([blob], e.filename, { type: e.mime }), e.sha);
      await content(e, s.opened.payload);
      staged.push({
        key: key(e),
        entry: rows.get(key(e))?.entry || e,
        uid,
        ...(!portable && !occupied.has(e.id) && Number.isSafeInteger(snapshot.placements?.[e.id])
          ? { placement: snapshot.placements[e.id] } : {}),
        ref: s.reference,
        pending: !rows.has(key(e)),
        ...(portable ? {copy:true} : {}),
      });
    }
    check();
    if (restore === "select") {
      // Only an explicit selection is published. Never upload the backup,
      // notes, Trash or view-only content to a public folder.
      const hidden = new Set<string>();
      if (!portable) for (const [id, value] of Object.entries(snapshot.placements ?? {}))
        if (Number(value) % 2) for (const child of descendants(id,all)) hidden.add(child);
      return heads(all).filter(e => !hidden.has(e.id) && (e.kind === "document" || e.kind === "file") &&
        (!e.readOnly || e.download)).map(e=>({
          name:e.alias ?? e.name, sha:e.sha,
          file:new File([verified.get(e.sha)!],e.filename,{type:e.mime}),
        }));
    }
    if (restore) {
      await write(staged);
      for (const r of staged) {
        rows.set(r.key, r);
        if (r.placement) observe(r.entry.id, r.placement);
      }
      update();
    }
  }
  async function selectImage(file: File) {
    if (!uid || !share || !grant?.canAdd) throw Error("View only.");
    const native = await import("./native");
    const source = await native.admit(file);
    return (await inspect(source.opened, "select")) ?? [];
  }
  async function restore(file: File) {
    const native = await import("./native");
    const source = await native.admit(file);
    if (!uid || share) throw Error("Restore this image in your Drive.");
    await inspect(source.opened, true);
  }
  async function acceptCopies(saved:Row[]){
    if(share||!uid||saved.some(row=>row.uid!==uid||!row.copy||row.key!==key(row.entry)))throw Error("Account changed.");
    await restoreRows();
    check();
    for(const row of saved)if(!rows.has(row.key))rows.set(row.key,row);
    update();
    void flush(new Set(saved.map(row=>row.entry.id))).catch(()=>{if(active)update();});
  }
  async function saveCopy(personalDrive?:{acceptCopies:typeof acceptCopies}) {
    if (firstStamp) await changes();
    if (!grant?.keep || !uid) throw Error("Open your account first.");
    const saved = (await read(uid)).filter(r => "entry" in r);
    const staged: Row[] = [];
    const separate = new Set(drafts());
    for (const shared of entries()) {
      if (separate.has(shared)) continue;
      if (shared.kind === "note") continue;
      const entry = { ...shared, readOnly: true, reuse: grant.reuse, download: grant.download };
      if (saved.some((r) => r.key === key(entry))) continue;
      const o = await open(entry),
        native = await import("./native");
      const r = rows.get(key(entry))!;
      const ref = r.ref || (await native.admit(o.file, o.sha)).reference;
      staged.push({ key: key(entry), entry, uid, ref, pending: true, copy: true });
    }
    check();
    await write(staged);
    if(personalDrive)return personalDrive.acceptCopies(staged);
    // A saved copy belongs to the personal catalog. Never replace the active
    // editor's placement or send its writes under the personal copy's scope.
    const personal = new Map([...saved, ...staged].map((r) => [r.key, r]));
    void (async () => {
      for (const row of staged) {
        check();
        await publish(personal.get(row.key)!, personal);
      }
    })().catch(() => {
      /* The personal Drive retries held rows on reopen. */
    });
  }
  function visit(e: Entry, action: "open" | "download") {
    if (uid && grant && grant.access !== "public") void send({ op: "visit", id: e.id, action }).catch(() => {});
  }
  async function activity(e: Entry): Promise<{ recipient: string; action: string; at: number }[]> {
    return (await send({ op: "activity", id: e.id })).visits;
  }
  return {
    drafts,
    pin,
    get openingChildren() { return Boolean(firstStamp); },
    filing,
    trashSelection,
    emptyTrash,
    rename,
    relocate,
    move,
    pendingItem: (e: Entry) => !!rows.get(key(e))?.pending,
    async recover(e: Entry) {
      if (!drafts().some((x) => x === e)) throw Error("This change is already delivered.");
      const original = await open(e);
      check();
      download(original.file, original.file.name);
    },
    visit,
    activity,
    resume() {
      active = true;
    },
    changes,
    postNote,
    fork,
    saveCopy,
    acceptCopies,
    start,
    restoreRows,
    pull,
    add,
    entries,
    open,
    presented,
    present,
    flush,
    archive,
    backup,
    restore,
    selectImage,
    shareWith,
    followFolder,
    contributors,
    exclude,
    retryMessage,
    revoke,
    close() {
      active = false;
      opened.clear();
      retained.clear();
      imageJob = undefined;
    },
    get sharingKnown() { return sharingKnown; },
    get grants() {
      return grants;
    },
    get incoming() {
      return linking ? [linking, ...incoming.filter(g => g.id !== linking?.id)] : incoming;
    },
    get grant() {
      return grant;
    },
    get pending() {
      return [...rows.values()].some((r) => r.pending);
    },
  };
}
