import {
  address,
  digest,
  blockSize,
  clean,
  content,
  descendants,
  fromBase64,
  heads,
  lineage,
  revision,
  toBase64,
  valid,
  type Options,
  type Citation,
  type Catalog,
  type Entry,
  type Grant,
  type Host,
  type Kind,
  type Opened,
} from "./model";
type Row = { copy?: boolean; key: string; uid: string; entry: Entry; ref?: string; pending?: boolean };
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
  return new Promise<Row[]>((yes, no) => {
    const r = store.index("uid").getAll(uid);
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
  });
}
async function write(values: Row[]) {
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
export function createDrive(host: Host, share: string, update: () => void) {
  const { uid } = host,
    rows = new Map<string, Row>(),
    opened = new Map<string, Promise<Opened>>(),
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
  const entries = () => Array.from(rows.values(), (r) => r.entry);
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
  const remember = (e: Entry, work: Promise<Opened>) => {
    if (opened.size >= 12) opened.delete(opened.keys().next().value!);
    opened.set(e.sha, work);
    void work.catch(() => opened.delete(e.sha));
    return work;
  };
  function open(e: Entry) {
    check();
    return (
      opened.get(e.sha) ??
      remember(
        e,
        (async () => {
          const native = import("./native");
          const r = rows.get(key(e));
          if (!r) throw Error("Missing item.");
          if (r.ref) {
            const found = await (await native).held(r.ref, e.sha);
            if (found) return found;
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
          const result = await (await native).admit(file, e.sha);
          check();
          r.ref = result.reference;
          if (!share) await write([r]);
          return result.opened;
        })(),
      )
    );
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
        entry: share ? { ...result.entry, parent: e.parent } : result.entry,
        pending: false,
      };
      await persist(done);
      catalog.set(r.key, done);
      if (catalog === rows) {
        if (!share && !e.previous && e.parent && !e.privateInFolder && !e.readOnly && e.kind !== "note")
          grants = grants.map(g => g.live && g.items.includes(e.parent) && !g.items.includes(e.id)
            ? {...g, items:[...g.items, e.id]} : g);
        update();
      }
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
  let stamp = "";
  async function changes() {
    const result = await send({ op: "changes", stamp });
    check();
    if (result.grant) grant = result.grant;
    if (result.entries) await merge(result.entries);
    stamp = result.stamp;
  }
  async function pull() {
    const data = (await send({ op: "index" })) as Catalog & { grant?: Grant };
    check();
    grant = data.grant;
    grants = data.grants || [];
    incoming = data.incoming || [];
    await merge(data.entries);
  }
  async function merge(entries: Entry[]) {
    if (share && grant) {
      const permitted = new Set(grant.items);
      for (const [k, r] of rows) {
        if (!r.pending && !permitted.has(r.entry.kind === "note" ? r.entry.parent : r.entry.id)) {
          rows.delete(k);
          opened.delete(r.entry.sha);
        }
      }
    }
    const changed: Row[] = [];
    for (const e of entries) {
      if (!valid(e)) throw Error("Drive could not read a placement.");
      const k = key(e),
        old = rows.get(k);
      if (!old || old.pending) {
        const row = { ...old, uid, key: k, entry: e, pending: false };
        rows.set(k, row);
        changed.push(row);
      }
    }
    update();
    if (!share && changed.length) await write(changed);
    if (share && uid) for (const r of changed) if (r.ref) await persist(r);
  }
  let restoring: Promise<void> | undefined;
  function restoreRows(){
    return restoring ??= readRows().catch(error=>{restoring=undefined;throw error;});
  }
  async function readRows() {
    if (share && uid) {
      for (const r of await read(scope)) {
        if (r.uid !== scope || !r.pending || !r.ref || !valid(r.entry) || r.key !== draftKey(key(r.entry)))
          continue;
        const k = key(r.entry);
        if (!rows.has(k)) rows.set(k, { ...r, uid, key: k });
      }
      check();
      update();
    }
    if (!share && uid) {
      for (const r of await read(uid)) {
        if (r.uid === uid && valid(r.entry) && key(r.entry) === r.key) rows.set(r.key, r);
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
    await restoreRows();
    if (uid || share) {
      await pull();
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
      (share && (kind === "note" ? !grant?.discussion : !prior || grant?.access !== "edit"))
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
    grants = [...grants.filter((g) => g.id !== result.grant.id), result.grant];
    update();
    return result;
  }
  async function followFolder(id: string) {
    const result = await send({ op: "followFolder", share: id });
    grants = grants.map(g => g.id === id ? result.grant : g);
    update();
  }
  async function exclude(id: string) {
    await send({ op: "exclude", id });
    const branch = descendants(id, entries());
    grants = grants.map(g => branch.has(g.root) ? g : {...g, items:g.items.filter(item => !branch.has(item))});
    update();
  }
  async function revoke(id: string) {
    const r = await host.request({ op: "revoke", uid, share: id });
    if (!r.ok) throw Error("Access could not be removed.");
    grants = grants.filter((g) => g.id !== id);
    update();
  }
  async function archive(root?: Entry, portable = false, progress?: (message:string)=>void) {
    if (share && (!root || !grant?.download || !grant.items.includes(root.id))) throw Error("This is view only.");
    const { default: JSZip } = await import("jszip");
    const all = entries(),
      zip = new JSZip(),
      chosen = root ? descendants(root.id, all) : null;
    const selected = all.filter((e) => !chosen || (e.kind !== "note" && chosen.has(e.id)
      && (!share || (grant?.items.includes(e.id) && !rows.get(key(e))?.pending))));
    if (root && selected.some((e) => e.readOnly && !e.download))
      throw Error("This folder contains view-only items.");
    const files = new Map<string, Entry>();
    for (const e of selected) {
      lineage(e, selected);
      if (!files.has(e.sha)) {
        files.set(e.sha, e);
      }
    }
    const pending = [...files.values()].sort((a,b)=>b.size-a.size).values();
    let done = 0;
    async function collect() {
      for (const item of pending) {
        zip.file("originals/" + item.sha, (await open(item)).file);
        progress?.("Verified " + (++done) + " of " + files.size + " originals");
      }
    }
    await Promise.all(Array.from({length:4}, collect));
    zip.file(
      "drive.json",
      JSON.stringify({
        schema: "receiz.drive.export.v1",
        uid: portable ? "" : uid,
        ...(portable ? { sharedRoot: root!.id } : {}),
        entries: selected.map(e => ({
          ...e,
          ...(e.id === root?.id ? {parent:""} : {}),
          ...(portable ? {readOnly:true, reuse:false, download:true} : {}),
        })),
      }),
    );
    return zip.generateAsync({ type: "uint8array", compression: "STORE" });
  }
  async function backup(root?: Entry, progress?: (message:string)=>void) {
    if (share && (!grant?.download || !root || root.id !== grant.root)) throw Error("This is view only.");
    if (!share && root) throw Error("Open the shared link first.");
    const native = await import("./native");
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#102139";
    c.fillRect(0, 0, 1080, 1080);
    const icon = new Image();
    icon.src = "/drive-assets/studio.webp";
    try {
      await icon.decode();
      c.drawImage(icon, 140, 120, 800, 532);
    } catch {
      /* Optional cover art cannot gate recovery. */
    }
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.font = "80px Georgia";
    c.fillText(root?.name || host.brand + " Drive", 540, 780, 960);
    c.font = "32px system-ui";
    const count = entries().filter(e => !share || (grant?.items.includes(e.id) && !rows.get(key(e))?.pending));
    c.fillText(heads(count).length + " items · " + count.length + " proofs", 540, 866);
    const art = await new Promise<Blob>((yes, no) =>
      canvas.toBlob((b) => (b ? yes(b) : no(Error("Image export failed.")))),
    );
    const png = native.pack(new Uint8Array(await art.arrayBuffer()), await archive(root, !!share, progress));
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
      download(file, root.name + ".png");
      return;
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
    download(proof.opened.file, "Drive.png");
  }
  async function inspect(image: Opened, restore: boolean, expectedRoot?: string) {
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
    const occupied = new Set(entries().map(e=>e.id));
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
    for (const e of all) {
      lineage(e, all);
      if (e.parent && !all.some((p) => p.id === e.parent && (e.kind === "note" || p.kind === "folder")))
        throw Error("Missing folder.");
      const bytes = zip.get("originals/" + e.sha);
      if (!bytes) throw Error("Missing original.");
      const blob = new Blob([new Uint8Array(bytes)]);
      if (blob.size !== e.size || (await digest(blob)) !== e.sha) throw Error("Incomplete image.");
      if (!restore || rows.get(key(e))?.ref) continue;
      if (portable && occupied.has(e.id)) throw Error("This folder already has a different version in Drive.");
      const s = await native.admit(new File([blob], e.filename, { type: e.mime }), e.sha);
      await content(e, s.opened.payload);
      staged.push({
        key: key(e),
        entry: rows.get(key(e))?.entry || e,
        uid,
        ref: s.reference,
        pending: !rows.has(key(e)),
        ...(portable ? {copy:true} : {}),
      });
    }
    check();
    if (restore) {
      await write(staged);
      for (const r of staged) rows.set(r.key, r);
      update();
    }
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
    if (!grant?.keep || !uid) throw Error("Open your account first.");
    const saved = await read(uid);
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
    flush,
    archive,
    backup,
    restore,
    shareWith,
    followFolder,
    exclude,
    retryMessage,
    revoke,
    close() {
      active = false;
      opened.clear();
    },
    get grants() {
      return grants;
    },
    get incoming() {
      return incoming;
    },
    get grant() {
      return grant;
    },
    get pending() {
      return [...rows.values()].some((r) => r.pending);
    },
  };
}
