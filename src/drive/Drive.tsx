"use client";
import { createPortal } from "react-dom";
import { lazy, Suspense, useEffect, useCallback, useReducer, useRef, useState, type ReactNode, type DragEvent, type TouchEvent as ReactTouchEvent } from "react";
import {
  ArrowLeft,
  Trash2,
  Pencil,
  RotateCcw,
  CodeXml,
  Box,
  Folder,
  Video,
  FileArchive,
  ArrowUpRight,
  AudioLines,
  BadgeCheck,
  Check,
  ChevronRight,
  Download,
  Ellipsis,
  Eye,
  File as FileIcon,
  FilePlus,
  FileText,
  FolderPlus,
  Globe,
  HandCoins,
  HardDrive,
  History,
  Image as Picture,

  LayoutGrid,
  Link2,
  List,
  LockKeyhole,
  Plus,
  Search,
  Share2,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  address,
  descendants,
  heads,
  lineage,
  type Entry,
  type Options,
  type Grant,
  type Host,
} from "./model";
import { createDrive, download, format } from "./engine";
import driveStyles from "./drive.css?inline";
import {openDrive,followDriveLink} from "./navigation";

import { touchPickup } from "./touchPickup";
import { FilePreview } from "./FilePreview";
const Editor = lazy(() => import("./Editor"));
type Engine = ReturnType<typeof createDrive>;
function useOriginal(d: Engine, e: Entry, visible = true) {
  type View = Awaited<ReturnType<Engine["present"]>>;
  const [result, set] = useState<{ drive: Engine; entry: Entry; view?: View }>();
  const current = result?.drive === d && result.entry === e ? result : undefined;
  const view = visible ? (current?.view ?? d.presented(e)) : undefined;
  useEffect(() => {
    if (!visible) {
      if (current) queueMicrotask(() => set(undefined));
      return;
    }
    if (view || current) return;
    let live = true;
    void d.present(e).then(
      value => { if (live) set({ drive: d, entry: e, view: value }); },
      () => { if (live) set({ drive: d, entry: e }); },
    );
    return () => { live = false; };
  }, [d, e, visible, view, current]);
  // Keep resource URLs local to the mounted consumer. Warm media should
  // paint in the first frame without keeping object URLs alive on close.
  const original = view?.original;
  const mediaRef = useCallback((element: HTMLImageElement | HTMLMediaElement | null) => {
    if (!element || !original) return;
    const payload = original.payload;
    const url = URL.createObjectURL(payload.slice(0, payload.size, original.type));
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [original]);
  return { item: view, mediaRef, error: !!current && !view };
}
function Thumb({ d, e, prepare }: { d: Engine; e: Entry; prepare: boolean }) {
  const photo = /\.(png|jpe?g|webp|gif|avif)$/i.test(e.name);
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if ((!prepare && (!photo || e.size >= 8000000)) || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: photo ? "120px" : "0px",
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [photo, e.size, prepare]);
  const { item, mediaRef } = useOriginal(d, e, visible && photo);
  useEffect(() => {
    if (prepare && visible && !photo && !d.presented(e)) void d.present(e).catch(() => {});
  }, [d, e, prepare, visible, photo]);
  const Icon =
    /\.html?$/i.test(e.name) ? CodeXml :
    /\.(fcstd|step|stl|obj|glb)$/i.test(e.name) ? Box :
    /\.(mp4|webm|mov|m4v)$/i.test(e.name) ? Video :
    /\.(zip|gz)$/i.test(e.name) ? FileArchive :
    /\.(txt|md|pdf|docx)$/i.test(e.name) ? FileText :
    e.kind === "link"
      ? Link2
      : e.kind === "document"
        ? FileText
        : photo
          ? Picture
          : /\.(mp3|wav|m4a)$/i.test(e.name)
            ? AudioLines
            : FileIcon;
  return (
    <span
      ref={ref}
      className="dv-thumb"
      data-kind={e.kind}
      data-format={e.name.split(".").pop()?.toLowerCase()}
    >
      {item?.original.type.match(/^image\/(png|jpeg|gif|avif|webp)$/) ? (
        <img alt="" ref={mediaRef} />
      ) : (
        <Icon />
      )}
    </span>
  );
}
function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}
type Mode =
  | "new"
  | "folder"
  | "link"
  | "document"
  | "options"
  | "share"
  | "view"
  | "history"
  | "transfer"
  | "preview"
  | "trash"
  | "emptyTrash"
  | "move"
  | "rename"
  | "remove"
  | "shareDrive"
  | "image"
  | "backup";
function ContributorSettings({link, busy, apply}:{link:Grant; busy:boolean; apply:(mode:Grant["addMode"],people:string[])=>void}) {
  const [mode,choose]=useState(link.addMode ?? "off");
  const [people,set]=useState((link.people??[]).join(", "));
  return <details className="dv-settings"><summary>Who can add files · {link.addMode==="anyone"?"Anyone":link.addMode==="selected"?"Selected IDs":"Only me"}</summary>
    {(["off","selected","anyone"] as const).map(value=><label key={value} className="dv-scope">
      <input type="radio" name={"access-"+link.id} checked={mode===value} onChange={()=>choose(value)}/>
      {value==="off"?"Only me":value==="selected"?"Specific Receiz IDs":"Anyone with the link"}
    </label>)}
    {mode==="selected" && <input aria-label="Allowed Receiz IDs" placeholder="@name, @name or email" value={people} onChange={ev=>set(ev.target.value)}/>}
    <p>New files are public. Contributors can’t change or delete existing files.</p>
    <button className="dv-primary" disabled={busy || (mode==="selected" && !people.trim())}
      onClick={()=>apply(mode,people.split(",").map(value=>value.trim()).filter(Boolean))}>Save upload access</button>
  </details>;
}
function ImageStage({drive, root}: {drive:Engine; root?:Entry}) {
  const [ready, setReady] = useState<{file:File; src:string}>();
  const [status, progress] = useState("Preparing your image…");
  const [failure, fail] = useState("");
  const [attempt, retry] = useReducer(n => n + 1, 0);
  useEffect(() => {
    let live = true, src = "";
    void drive.backup(root, text => {if (live) progress(text);}).then(file => {
      if (!live) return;
      src = URL.createObjectURL(file);
      setReady({file,src});
    }).catch(error => {
      if (live) fail(error instanceof Error && /^(Drive changed|This image exceeds|This is view only)/.test(error.message)
        ? error.message : "Couldn’t finish the image. Your originals are safe.");
    });
    return () => {live=false; if(src) URL.revokeObjectURL(src);};
  }, [drive,root,attempt]);
  const canShare = ready && navigator.canShare?.({files:[ready.file]});
  return <div className="dv-image-stage">
    <div className="dv-image-frame" aria-busy={!ready && !failure}>
      {ready ? <img src={ready.src} alt="Sealed Drive image"/> : <HardDrive size={52}/>}
    </div>
    {ready ? <>
      <strong><BadgeCheck size={18}/> Sealed PNG · {format(ready.file.size)}</strong>
      {canShare && <button className="dv-primary" onClick={async()=>{
        try {
          await navigator.share({files:[ready.file]});
          if(root) drive.visit(root,"download");
        } catch (error) {
          if ((error as Error).name !== "AbortError") fail("Use Download PNG to save the original.");
        }
      }}><Share2/>Save to Photos or share</button>}
      <button className={canShare ? "dv-action" : "dv-primary"} onClick={()=>{
        download(ready.file,ready.file.name);
        if(root) drive.visit(root,"download");
      }}><Download/>Download PNG</button>
      <p>{canShare && "Choose Save Image if available. "}Keep the original PNG in Files for recovery. Photo apps can remove the embedded files.</p>
    </> : !failure && <p role="status">{status}</p>}
    {failure && <p role="alert">{failure}</p>}
    {failure && !ready && <button className="dv-action" onClick={()=>{fail("");progress("Preparing your image…");retry();}}>Try again</button>}
  </div>;
}
export function Opening() {
  return <div role="status" className="dv-opening" aria-busy="true">
    <HardDrive size={22}/><span>Opening Drive…</span>
  </div>;
}
function Activity({ d, e }: { d: Engine; e: Entry }) {
  const [events, set] = useState<Awaited<ReturnType<Engine["activity"]>>>();
  const [failed, error] = useState(false);
  return (
    <details
      onToggle={(ev) => {
        if (ev.currentTarget.open)
          void d
            .activity(e)
            .then(set)
            .catch(() => error(true));
      }}
      className="dv-settings"
    >
      <summary>Private link activity</summary>
      <small>
        First open and download request for each private invite. Offline actions and public views aren’t
        tracked.
      </small>
      {failed ? (
        <p>Connect to check activity.</p>
      ) : events?.length === 0 ? (
        <p>No requests recorded.</p>
      ) : (
        events?.map((v) => (
          <p key={v.recipient + v.action + v.at}>
            {v.recipient} · {v.action === "download" ? "Requested download" : "Opened"} ·{" "}
            {new Date(v.at).toLocaleString()}
          </p>
        ))
      )}
    </details>
  );
}
function Comment({ entry, d, reply }: { entry: Entry; d: Engine; reply: (text: string) => void }) {
  const { item, error } = useOriginal(d, entry);
  if (error) return <p>Could not verify a note.</p>;
  return item ? (
    <div className="dv-comment">
      <strong>{item.original.owner || "Contributor"}</strong>
      <small>
        {item.original.pulse ? "Kai " + item.original.pulse + " · " : ""}On version{" "}
        {entry.basis?.sha.slice(0, 10)}
      </small>
      <p>{item.body}</p>
      {item.body.startsWith("Task · ") && (
        <button onClick={() => reply("Completed task " + entry.sha + " · " + item.body.slice(7, 260))}>
          <Check size={16} />
          Record completion
        </button>
      )}
    </div>
  ) : null;
}
function Discussion({
  d,
  e,
  rooms,
  post,
  busy,
}: {
  d: Engine;
  e: Entry;
  rooms: Grant[];
  post: (g: Grant, text: string) => Promise<boolean>;
  busy: boolean;
}) {
  return (
    <div className="dv-discussion">
      {rooms
        .filter((g) => g.discussion)
        .map((g) => (
          <details key={g.id}>
            <summary>
              {g.access === "public" ? "Public notes" : "Private notes"}
              {g.recipient ? " · " + g.recipient : ""}
            </summary>
            {d
              .entries()
              .filter((n) => n.kind === "note" && n.parent === e.id && n.room === g.id)
              .map((n) => (
                <Comment entry={n} key={n.sha} d={d} reply={(text) => void post(g, text)} />
              ))}
            <form
              onSubmit={async (ev) => {
                ev.preventDefault();
                const form = ev.currentTarget;
                const data = new FormData(form);
                if (await post(g, (data.has("task") ? "Task · " : "") + String(data.get("note")))) form.reset();
              }}
            >
              <label className="dv-task">
                <input name="task" type="checkbox" />
                Add as task
              </label>
              <textarea
                aria-label="Note"
                name="note"
                required
                maxLength={1980}
                placeholder="Leave a note on this version…"
              />
              <small>
                {g.access === "public"
                  ? "Anyone with the link can read your note and signing identity."
                  : "Visible to the sender and recipient."}
              </small>
              <button disabled={busy} className="dv-primary">
                Post note
              </button>
            </form>
          </details>
        ))}
    </div>
  );
}
function Viewer({
  d,
  e,
  edit,
  currentVersion,
  busy,
  save,
  history,
  sharedDownload,
  canDownload,
}: {
  d: Engine;
  canDownload: boolean;
  sharedDownload?: () => void;
  e: Entry;
  edit: boolean;
  currentVersion: boolean;
  busy: boolean;
  save: (body: string) => Promise<void>;
  history: () => void;
}) {
  const { item, error, mediaRef } = useOriginal(d, e);

  if (error) return <p role="alert">Could not verify this original. Reopen it from its source.</p>;
  if (!item) return <p role="status">Opening file…</p>;
  const { original: o, body, html, text } = item;
  const sealedOriginal = canDownload && (
    <button className="dv-action" onClick={() => {
      d.visit(e, "download");
      download(o.file, o.file.name);
    }}>
      <Download />
      Download sealed original
    </button>
  );
  return (
    <>
      {e.kind === "document" ||
      (e.kind === "file" && (edit || !/\.(txt|md)$/i.test(o.name)) && /\.(docx|xlsx|pdf|txt|csv|md)$/i.test(o.name) && o.payload.size <= 12582912) ? (
        <Suspense fallback={<p>Opening…</p>}>
          <Editor
            canDownload={canDownload && (!sharedDownload || edit)}
            name={e.alias ?? e.name}
            original={o}
            body={e.kind === "document" ? body : undefined}
            busy={busy}
            edit={edit}
            currentVersion={currentVersion}
            save={(_, v) => save(v)}
          />
        </Suspense>
      ) : e.kind === "link" ? (
        <a className="dv-action" href={address(body)} rel="noreferrer noopener" target="_blank">
          {body}
          <ArrowUpRight />
        </a>
      ) : /^image\/(jpeg|png|gif|webp|avif)$/.test(o.type) ? (
        <img className="dv-picture" ref={mediaRef} alt={e.alias ?? e.name} />
      ) : o.type.startsWith("audio/") ? (
        <audio controls ref={mediaRef} />
      ) : o.type.startsWith("video/") ? (
        <video controls playsInline ref={mediaRef} />
      ) : <FilePreview original={o} html={html} text={text}/>}
      <details className="dv-record"><summary><BadgeCheck size={17}/> Verified original</summary>

      {o.owner && <p>Owner · {o.owner}</p>}
      <p>
        Sealed · {o.sealedAt ? new Date(o.sealedAt).toLocaleString() : "See original"}
        <br />
        Added · {new Date(e.at).toLocaleString()}
      </p>
      {o.pulse && <small>Kai {o.pulse}</small>}
      {sharedDownload && o.file.type !== "application/vnd.receiz.bundle+json" &&
        !/\.(?:receiz)?bundle$/i.test(o.file.name) && sealedOriginal}
      </details>
      {o.historyHead && (
        <details>
          <summary>Verified document history</summary>
          <p>Current proof</p>
          <code>{o.historyHead}</code>
          {o.previousHead && (
            <>
              <p>Previous proof</p>
              <code>{o.previousHead}</code>
            </>
          )}
        </details>
      )}
      {e.basis && (
        <details>
          <summary>Source reference</summary>
          <p>
            {e.basis.owner} · Kai {e.basis.pulse}
          </p>
          <code>{e.basis.sha}</code>
        </details>
      )}
      {canDownload && (sharedDownload ? (
        <button className="dv-action" disabled={busy} onClick={sharedDownload}>
          <Download />
          Download file
        </button>
      ) : (
        <>
          {sealedOriginal}
          {e.kind === "file" && (
            <button
              className="dv-action"
              onClick={() => {
                d.visit(e, "download");
                download(o.payload, o.name);
              }}
            >
              <Download />
              Download file
            </button>
          )}
        </>
      ))}
      <button className="dv-action" onClick={history}>
        <History />
        Version history
      </button>
    </>
  );
}
export default function Drive({host,personal,onEnter,arrival,consume,active=true,share=new URLSearchParams(location.search).get("share")||"",onAccount}:{
  arrival?:Grant; consume?:()=>void; onEnter?:(grant:Grant, stay?:boolean)=>Promise<void>; host:Host; personal?:Engine; active?:boolean; share?:string; onAccount?:()=>void;
}) {
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const [d] = useState(() => !share && personal ? personal : createDrive(host, share, redraw));
  const [mode, show] = useState<Mode | null>(null),
    [selected, select] = useState<Entry>();
  const [folder, go] = useState(""),
    [grid, layout] = useState(false),
    [query, search] = useState("");
  const [name, label] = useState(""),
    [text, change] = useState(""),
    [who, invite] = useState(""),
    [role, permit] = useState<Grant["access"]>("view");
  const [syncFailed, failed] = useState(false);
  const [notice, say] = useState(""),
    [busy, working] = useState(""),
    [ready, loaded] = useState(false),
    [url, copy] = useState(""),
    [unsent, retry] = useState("");
  const [clearItems, reviewTrash] = useState<ReturnType<typeof d.trashSelection>>([]);
  const [allFolders, expand] = useState(false);
  const [privateItem, setPrivate] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(() => { setCopied(false); }, [url]);
  const file = useRef<HTMLInputElement>(null),
    pick = useRef<"restore" | "upload" | "proof" | "select">("upload"),
    lock = useRef(false);
  const [choices, chooseFiles] = useState<Awaited<ReturnType<Engine["selectImage"]>>>([]);
  const [picked, markFiles] = useState<Set<number>>(new Set());
  const [options, configure] = useState<Options>({});
  const drafts = new Set(d.drafts());
  const { active: all, trash } = d.filing(),
    latest = heads(all.filter((item) => !drafts.has(item)))
      .filter((e) => e.kind !== "note")
      .sort((a, b) => b.at - a.at);
  const root = latest.find((e) => e.id === d.grant?.root),
    current = latest.find((e) => e.id === (folder || root?.id));
  const folders = latest.filter((e) => e.kind === "folder" && e.parent === folder);
  const filtered = latest.filter((e) =>
    query ? (e.alias ?? e.name).toLowerCase().includes(query.toLowerCase()) : e.parent === folder && e.kind !== "folder",
  );
  const visible = share
    ? current?.kind === "folder"
      ? latest.filter((e) => e.parent === current.id)
      : root
        ? [root]
        : []
    : filtered;

  const error = (cause: unknown) => {
    const code = cause instanceof Error ? cause.message : "";
    if (code.includes("PRIVATE_RECOVERY_MATERIAL")) return say("This contains private recovery material. Keep it in your identity backup.");
    if (code.includes("ARCHIVE_RECURSION_FORBIDDEN")) return say("Drive can’t check an archive inside another archive for private data. Keep the original intact. You can add the inner files separately.");
    if (code.includes("PRIVACY_INSPECTION_UNAVAILABLE:gzip")) return say("Drive couldn’t safely read this gzip file. Check that it’s complete and within the size limits.");
    if (code.includes("PRIVACY_INSPECTION")) return say("Drive could not check the archive for private data. Select an unencrypted ZIP or its individual files.");
    if (code.includes("predecessor_verification") || code.includes("IMPORTED_SOURCE")) return say("Drive could not verify the original. Select the complete sealed file.");
    if (cause instanceof DOMException && cause.name==="QuotaExceededError") return say("There isn’t enough space on this device. Free some space and retry.");
    say(
      cause instanceof Error && /^[A-Z][a-z].*\.$/.test(cause.message)
        ? cause.message
        : "Drive could not finish this action. Your originals are unchanged.",
    );
  };
  // The account panel keeps its admitted rows while covered. Only read local
  // custody before first use. The network never controls the first frame.
  const opened = useRef(false);
  useEffect(() => {
    let live = true;
    d.resume();
    queueMicrotask(() => {
      if (live && !share) void d.restoreRows().then(() => {
        if (live) loaded(true);
      }).catch(() => { if(live) say("Could not open files on this device."); });
    });
    return () => { live = false; d.close(); };
  }, [d,share]);
  useEffect(() => {
    if(!active)return;
    let live=true;
    const sync=()=>void d.start().then(()=>{
      opened.current=true;
      if (live && !d.pending) {
        failed(false);
        say(previous=>previous.startsWith("Showing files on this device.")||previous.startsWith("Saved on this device. Retry")?"":previous);
      }
      if(live)loaded(true);
    }).catch(()=>{
      if(!live)return;
      loaded(true);
      if(!share&&d.pending)failed(true);
      say(d.drafts().length ? "Your local changes are safe. Check the shared version before retrying."
        : share ? "This link is private or no longer available."
        : "Showing files on this device. Reconnect to check for changes.");
    });
    queueMicrotask(()=>{
      if (!live) return;
      if (!opened.current) sync();

    });
    window.addEventListener("online",sync);
    return ()=>{live=false;window.removeEventListener("online",sync);};
  },[active,d,share]);
  const entered = useRef<Grant | undefined>(undefined);
  useEffect(() => {
    if (!active || share || !arrival || entered.current === arrival) return;
    let live = true;
    queueMicrotask(() => {
      if (!live) return;
      entered.current = arrival;
      go("");
      search("");
      consume?.();
      void d.pin(arrival).catch(() => say("Could not save the shared link. Reopen the original link to retry."));
    });
    return () => { live = false; };
  }, [active, share, arrival, consume, d]);
  const watching = !!(
    (share && d.grant && (d.grant.live || d.grant.discussion || d.grant.access === "edit")) ||
    (!share &&
      d.grants.some(
        (g) =>
          (g.discussion || g.access === "edit") &&
          (g.items.includes(folder) || (!!selected && g.items.includes(selected.id) && mode === "view")),
      ))
  );
  useEffect(() => {
    if (!active || (!watching && share)) return;
    let stopped = false,
      running = false;
    async function poll() {
      if (stopped || running || document.hidden || !navigator.onLine || (!watching && !opened.current)) return;
      running = true;
      try {
        await d.changes();
      } catch {
        if (!stopped && share) say("Cannot check for updates. Your open copy has been kept.");
      } finally {
        running = false;
      }
    }
    const timer = watching ? setInterval(poll, 4500) : undefined;
    document.addEventListener("visibilitychange", poll);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [active, watching, share, d]);
  const close = () => {
    if (
      !lock.current &&
      (!document.querySelector(".dv-office[data-dirty=true]") || confirm("Discard unsaved changes?"))
    ) {
      chooseFiles([]);
      show(null);
      say("");
    }
  };
  function sheet(next: Mode, item?: Entry) {
    configure({live:item?.kind === "folder"});
    setPrivate(false);
    retry("");
    select(item);
    show(next);
    label("");
    change("");
    invite("");
    permit("view");
    copy("");
    say("");
  }
  async function run(status: string, fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    working(status);
    say("");
    try {
      await fn();
    } catch (e) {
      error(e);
    } finally {
      lock.current = false;
      working("");
    }
  }
  function sync() {
    void d
      .flush()
      .then(() => failed(false))
      .catch(() => {
        failed(true);
        say("Saved on this device. Retry delivery when connected.");
      });
  }
  const add = (kind: "folder" | "link" | "document") =>
    run("Sealing…", async () => {
      await d.add(kind, name.trim(), folder, text, undefined, false, undefined, undefined, privateItem);
      show(null);
      sync();
    });
  const choose = (kind: typeof pick.current) => {
    pick.current = kind;
    file.current!.multiple = kind === "upload" || kind === "proof";
    file.current!.accept = kind === "select" || kind === "restore" ? "image/png,.png" : "";
    file.current!.click();
  };
  const upload = (files: File[], action: typeof pick.current) =>
    run(action === "restore" ? "Checking backup…" : "Saving originals…", async () => {
      if (action === "select") {
        const list = await d.selectImage(files[0]);
        markFiles(new Set());
        chooseFiles(list);
        if (!list.length) say("No downloadable files in this image.");
        return;
      }
      let saved = 0;
      try {
        for (const f of files) {
          if (action === "restore") await d.restore(f);
          else await d.add("file", f.name, share ? d.grant!.root : folder, f, undefined, action === "proof", undefined, undefined, !share && privateItem);
          saved++;
        }
      } finally {
        if (saved) sync();
      }
      show(null);
      if (share) await d.changes();
      if (action === "restore") {go("");search("");}
      say(action === "restore" ? "Image added to Drive." : share ? "Added to the folder." : "Saved on this device.");
    });
  const shareLink = (id: string) => location.origin + "/drive?share=" + id;
  const get = (e: Entry) =>
    run("Preparing download…", async () => {
      if (!downloadable(e)) throw Error("This is view only.");
      d.visit(e, "download");
      if (e.kind === "folder")
        download(new Blob([new Uint8Array(await d.archive(e,false,working))], { type: "application/zip" }), (e.alias ?? e.name) + ".zip");
      else if (share && e.kind === "document") {
        const { decode, mime } = await import("./office");
        const { type, bytes } = decode((await d.present(e)).body);
        download(new Blob([new Uint8Array(bytes)], { type: mime[type] }), e.alias ?? e.name);
      } else {
        const o = await d.open(e);
        if (share && e.kind === "file") download(o.payload, e.alias ?? o.name);
        else download(o.file, o.file.name);
      }
    });
  const open = (e: Entry) => {
    d.visit(e, "open");
    if (e.kind === "folder") {
      if (d.openingChildren) void d.changes().catch(() => say("Could not open this folder. Try again."));
      go(e.id);
      search("");
      layout(true);
      show(null);
    } else { void d.present(e).catch(() => {}); sheet("view", e); }
  };
  const back = () => {
    go(current?.parent || "");
    layout(false);
    search("");
  };
  const rights = (e: Entry) => d.grants.filter((g) => g.items.includes(e.id));
  const downloadable = (e: Entry) => (share ? !!d.grant?.download : !e.readOnly || !!e.download);
  const comments = (e: Entry) =>
    !host.uid ? null : (
      <Discussion
        d={d}
        e={e}
        busy={!!busy}
        rooms={share && d.grant ? [d.grant] : rights(e)}
        post={async (g, text) => {
          let success = false;
          await run("Sealing note…", async () => {
            await d.postNote(e, g.id, text);
            success = true;
            sync();
          });
          return success;
        }}
      />
    );
  const menu = (e: Entry) => {
    if (e.readOnly)
      return (
        <>
          <LockKeyhole />
          Saved · View only
        </>
      );
    const list = rights(e);
    if (!list.length && !e.privateInFolder && d.pendingItem(e) &&
        d.grants.some(g => g.live && g.access === "public" && g.items.includes(e.parent))) {
      return <><Globe />{syncFailed ? "Public folder · Retry delivery" : "Sharing in public folder…"}</>;
    }
    if (!list.length && !d.sharingKnown && !d.pendingItem(e)) return "Sharing unknown";
    return list.some((g) => g.access === "public") ? (
      <>
        <Globe />
        Anyone with link
      </>
    ) : list.length ? (
      <>
        <Users />
        {list.length} shared
      </>
    ) : (
      <>
        <LockKeyhole />
        Only me
      </>
    );
  };
  const dragging = useRef<Entry | null>(null);
  const gesture = useRef<(() => void) | null>(null);
  useEffect(()=>()=>{gesture.current?.();dragging.current=null;},[active,folder,query,mode,d]);
  const [hover,highlight] = useState<string | null>(null);
  const [destination,browse] = useState("");
  const destinations = mode==="move" && selected ? descendants(selected.id,all) : new Set<string>();
  const target = latest.find(item=>item.id===destination);
  function relocate(item:Entry,parent:string) {
    const dir=latest.find(candidate=>candidate.id===parent);
    const title=dir?.alias??dir?.name??"My Drive";
    void run("Moving…",async()=>{
      if (!await d.relocate(item,parent)) {
        if (!confirm("Moving to "+title+" will share this item through existing folder links. Continue?")) return;
        await d.relocate(item,parent,true);
      }
      show(null);
      say("Moved to "+title+".");
    });
  }
  function dropZone(parent:string) {
    return {
      "data-folder-target":parent,
      "data-drop":hover===parent || undefined,
      onDragOver:(event:DragEvent)=>{
        const item=dragging.current;
        if (!item || item.id===parent || item.parent===parent) return;
        event.preventDefault();
        event.dataTransfer.dropEffect="move";
        highlight(parent);
      },
      onDragLeave:(event:DragEvent)=>{
        if(!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) highlight(null);
      },
      onDrop:(event:DragEvent)=>{
        const item=dragging.current;
        if(!item)return;
        event.preventDefault();
        highlight(null);
        dragging.current=null;
        relocate(item,parent);
      },
    };
  }
  function draggable(item:Entry){
    if (share) return {};
    return {
      draggable:true,
      onTouchStart:(event:ReactTouchEvent<HTMLElement>)=>{
        if (event.touches.length!==1 || lock.current || (event.target as Element).closest("button[aria-label]"))return;
        gesture.current?.();
        gesture.current=touchPickup(event.currentTarget,event.touches[0],item,parent=>relocate(item,parent),()=>{gesture.current=null;});
      },
      onContextMenu:(event:React.MouseEvent)=>{if(gesture.current)event.preventDefault();},
      onDragStart:(event:DragEvent)=>{
        if(gesture.current){event.preventDefault();return;}
        event.dataTransfer.effectAllowed="move";
        event.dataTransfer.setData("application/x-receiz-drive",item.id);
        dragging.current=item;
      },
      onDragEnd:()=>{dragging.current=null;highlight(null);},
      ...(item.kind==="folder" && !item.readOnly ? dropZone(item.id) : {}),
    };
  }
  function row(e: Entry) {
    return (
      <article key={e.id+e.sha} {...draggable(e)}>
        <button className="dv-row" onPointerDown={event => {
          if (event.isPrimary && event.button === 0 && e.kind !== "folder" && e.size <= 512 * 1024)
            void d.present(e).catch(() => {});
        }} onClick={() => open(e)}>
          {e.kind === "folder" ? (
            <span className="dv-thumb" data-format="folder"><Folder/></span>
          ) : (
            <Thumb e={e} d={d} prepare={active && !mode && !!share && !!d.grant?.download &&
              e.kind === "file" && (e.size <= 512 * 1024 || (/\.html?$/i.test(e.name) && e.size <= 12 * 1024 * 1024))} />
          )}
          <span>
            <strong>{e.alias ?? e.name}</strong>
            <small>
              {e.kind === "link"
                ? "Link"
                : e.kind === "document"
                  ? e.name.includes(".")
                    ? e.name.split(".").pop()?.toUpperCase()
                    : "Document"
                  : e.kind === "folder"
                    ? "Folder"
                    : format(e.size)}{" "}
              ·{" "}
              {share
                ? d.grant?.access === "edit" &&
                  (e.kind === "document" ||
                    (e.kind === "file" && /\.(docx|pdf|xlsx|csv|txt|md)$/i.test(e.name)))
                  ? "Can edit"
                  : /\.html?$/i.test(e.name) ? "Interactive" : e.kind === "folder" ? d.openingChildren ? "Folder" : heads(all).filter(item=>item.kind!=="note" && item.parent===e.id).length + " items" : e.name.split(".").pop()?.toUpperCase() || "File"
                : menu(e)}
            </small>
          </span>
        </button>
        {(!share || downloadable(e)) && (
          <button
            aria-label={(share ? "Download " : "Options for ") + (e.alias ?? e.name)}
            onClick={() => (share ? get(e) : sheet("options", e))}
          >
            {share ? <Download /> : <Ellipsis />}
          </button>
        )}
      </article>
    );
  }
  const note = (busy || notice) && (
    <div className="dv-status" role="status">
      {busy || notice}
    </div>
  );
  const transferHandled = useRef(false);
  useEffect(() => {
    if (!ready || transferHandled.current || share || !host.transfer) return;
    const id = new URLSearchParams(location.search).get("transfer");
    if (!id) return;
    const item = d.entries().find((e) => e.id === id && e.kind === "file" && !e.readOnly);
    if (item) {
      transferHandled.current = true;
      queueMicrotask(() => {
        select(item);
        show("transfer");
      });
    }
  }, [host, d, ready, share]);
  const e = selected;
  const titles: Record<Mode, string> = {
    new: "New",
    folder: "New folder",
    link: "Save link",
    document: "New document",
    options: e?.alias || e?.name || "Options",
    share: "Share " + (e?.alias || e?.name || ""),
    view: e?.alias || e?.name || "Original",
    history: "Version history",
    transfer: "Transfer ownership",
    preview: "Recipient preview",
    trash: "Trash",
    emptyTrash: "Clear Trash?",
    move: "Move to",
    rename: "Rename",
    remove: "Move to Trash?",
    shareDrive: "Drive",
    image: "Drive image",
    backup: "Drive image",
  };
  const landing = !!share;
  const imageAction = share && grantImage();
  function grantImage(){
    if (!root || !d.grant) return null;
    return <button className="dv-image-save" disabled={!!busy} aria-label="Shared Drive options" title="Shared Drive options"
      onClick={()=>{chooseFiles([]);markFiles(new Set());sheet("shareDrive",root);}}><HardDrive size={22}/></button>;
  }
  return (
    <section aria-label="Drive" className="dv" data-brand={host.brand} data-shared={landing || undefined}>
      {/* Keep the sheet with the retained workspace or direct guest view.
          A signed-in share reuses the personal workspace's mounted sheet. */}
      {typeof driveStyles === "string" && (!share || !personal) && <style data-drive-styles="">{driveStyles}</style>}
      <div className="dv-inner">
        {imageAction && (document.getElementById("drive-image-action")
          ? createPortal(imageAction,document.getElementById("drive-image-action")!)
          : <div className="dv-share-tools">{imageAction}</div>)}
        {!mode && note}
        {drafts.size > 0 && (
          <section aria-label="Local revisions">
            <h2>Saved on this device</h2>
            <p>
              These changes are separate from the shared version. Download your sealed copy before resolving
              different edits.
            </p>
            {[...drafts].map((item) => (
              <button
                key={item.sha}
                className="dv-action"
                onClick={() => run("Opening…", () => d.recover(item))}
              >
                <Download />
                Download local copy · {item.alias ?? item.name} · {new Date(item.at).toLocaleString()}
              </button>
            ))}
            <button
              className="dv-action"
              onClick={() =>
                run("Sending…", async () => {
                  await d.pull();
                  await d.flush();
                })
              }
            >
              Retry delivery
            </button>
          </section>
        )}
        {landing ? (
          root ? (
            <>
              <div className="dv-intro">
                <small>{d.grant?.access === "public" ? <><Globe/>Public link</> : <><LockKeyhole/>Private link</>}
                  {d.grant?.live && <span>Live folder</span>}</small>
                <h1>{current?.alias ?? current?.name}</h1>
                {folder && d.openingChildren ? <Opening/> : <p>{d.grant?.sender && !/^(Bankeiz|Receiz) member$/.test(d.grant.sender) && <>Shared by {d.grant.sender} · </>}
                  {visible.length} {visible.length === 1 ? "item" : "items"} · {d.grant?.access === "edit" ? "Can edit" : d.grant?.download ? "View and download" : "View only"}
                </p>}
                {d.grant?.access !== "public" && <small>The sender can see opens and download requests.</small>}
              </div>
              {folder && (
                <button className="dv-action" onClick={back}>
                  <ArrowLeft />
                  Back
                </button>
              )}
              <div className="dv-pair">
                {d.grant?.download && (
                  <button className="dv-primary" onClick={() => get(current || root)}>
                    <Download />
                    {current?.kind === "folder" ? "Download all" : "Download"}
                  </button>
                )}
                {!host.uid && d.grant?.discussion && (
                  <button onClick={onAccount}>Sign in to leave notes</button>
                )}
                {host.uid && d.grant?.keep && (
                  <button
                    onClick={() =>
                      run("Saving…", async () => {
                        await d.saveCopy(personal);
                        say("Saved to your Drive.");
                      })
                    }
                  >
                    <FolderPlus />
                    Save to Drive
                  </button>
                )}
              </div>
              {current?.kind === "folder" && comments(current)}
              <div className="dv-list">{visible.map(row)}</div>
              <button className="dv-action" disabled={!!busy} onClick={() => run("Opening Drive…", async () => {
                if (!d.grant) return;
                const item = { ...d.grant, title:root.alias ?? root.name };
                if (onEnter) return onEnter(item);
                if (!personal) throw Error("Open your account to continue.");
                await personal.pin(item);
                openDrive();
              })}>
                <HardDrive/>My Drive
              </button>
              {!host.uid && <small>Use the ID on this device or create one when you continue.</small>}
            </>
          ) : (
            ready ? <h1>Access required</h1> : <Opening/>
          )
        ) : (
          <>
            {!!folder && (
              <button onClick={back} {...dropZone(current?.parent??"")} title="Drop here to move up one level">
                <ArrowLeft size={17} />
                Back
              </button>
            )}
            <header>
              <h1>{current?.alias || current?.name || "Drive"}</h1>
              <div>
                {!current && !!trash.length && (
                  <button aria-label="Trash" title="Trash" onClick={() => sheet("trash")}><Trash2 size={20}/></button>
                )}
                {current && !current.readOnly && (
                  <button onClick={() => sheet("share", current)}>
                    <Share2 />
                    Share
                  </button>
                )}
                <button className="dv-backup" aria-label="Drive image and sync" onClick={() => sheet("backup")}>
                  <HardDrive size={20} />
                </button>
                <button className="dv-primary" onClick={() => sheet("new")} aria-label="New">
                  <Plus />
                  {!current && "New"}
                </button>
              </div>
            </header>
            {current && comments(current)}
            <label className="dv-search">
              <Search />
              <input
                type="search"
                value={query}
                placeholder="Search Drive"
                onChange={(ev) => search(ev.target.value)}
              />
            </label>
            {!query && folders.length > 0 && (
              <>
                <header>
                  <h2>Folders</h2>
                  {folders.length > 2 && (
                    <button aria-expanded={allFolders} onClick={() => expand(!allFolders)}>{allFolders ? "Show less" : "See all"}</button>
                  )}
                </header>
                <div className={"dv-folders" + (!allFolders && folders.length > 2 ? " dv-strip" : "")}
                  role="region" aria-label="Folders">
                  {folders.map((f, i) => (
                    <div key={f.id} className="dv-folder" {...draggable(f)}>
                      <button onClick={() => open(f)}>
                        <img draggable={false} alt="" src={i % 2 ? "/drive-assets/personal.webp" : "/drive-assets/studio.webp"} />
                        <strong>{f.alias ?? f.name}</strong>
                        <small>{menu(f)}</small>
                      </button>
                      <button aria-label={"Options for " + (f.alias ?? f.name)} onClick={() => sheet("options", f)}>
                        <Ellipsis size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
            {!folder && !query && d.incoming.length > 0 && (
              <>
                <h2>Shared with me</h2>
                {d.incoming.map((g) => (
                  <a className="dv-action" key={g.id} href={shareLink(g.id)} onClick={followDriveLink}>
                    <Users />
                    <span>{g.title || g.sender}<small>{g.access === "edit" ? "Can edit" : "Can view"}</small></span>
                    <ChevronRight />
                  </a>
                ))}
              </>
            )}
            <header>
              <h2>{query ? "Results" : folder ? "Files" : "Recent"}</h2>
              <div className="dv-switch">
                <button aria-label="Grid" aria-pressed={grid} onClick={() => layout(true)}>
                  <LayoutGrid size={18} />
                </button>
                <button aria-label="List" aria-pressed={!grid} onClick={() => layout(false)}>
                  <List size={18} />
                </button>
              </div>
            </header>
            {!all.length && ready && !query && (
              <div
                className="dv-empty"
                onDragOver={(ev) => ev.preventDefault()}
                onDrop={(ev) => {
                  ev.preventDefault();
                  void upload(Array.from(ev.dataTransfer.files), "upload");
                }}
              >
                <img alt="" src="/drive-assets/studio.webp" />
                <h2>Make this space yours</h2>
                <p>Files, folders and links start private.</p>
                <button className="dv-primary" onClick={() => choose("upload")}>
                  <Upload />
                  Add files
                </button>
                <button onClick={() => choose("restore")}>Restore from image</button>
              </div>
            )}
            {query && !filtered.length && <p>No matching items</p>}
            <div className={grid ? "dv-grid" : "dv-list"}>{visible.map(row)}</div>
            {syncFailed && d.pending && (
              <button onClick={() => run("Sending…", async () => {await d.flush(); failed(false);say("Saved to Drive.");})}>Saved locally · Retry delivery</button>
            )}
          </>
        )}
        <input
          type="file"
          hidden
          ref={file}
          onChange={(ev) => {
            const files = Array.from(ev.target.files || []);
            ev.target.value = "";
            if (files.length) void upload(files, pick.current);
          }}
        />
        {active && mode && (
          <Sheet title={titles[mode]} close={close}>
            {note}
            {mode === "new" && (
              <>
                {folder && <label className="dv-scope">
                  <input type="checkbox" checked={privateItem} onChange={event=>setPrivate(event.target.checked)}/>
                  <span>Keep private in this folder<small>{privateItem ? "Excluded from folder links" :
                    d.grants.some(g=>g.items.includes(folder) && g.live && g.access==="public") ? "New items will be public" :
                    d.grants.some(g=>g.items.includes(folder) && !g.live && g.access==="public") ? "Fixed links exclude new items. Enable updates in Share." :
                    "New items follow live folder links"}</small></span>
                </label>}
                <button className="dv-action" onClick={() => choose("upload")}>
                  <Upload />
                  Upload files
                </button>
                <button className="dv-action" onClick={() => choose("proof")}>
                  <BadgeCheck />
                  Import Receized objects
                </button>
                <button className="dv-action" onClick={() => sheet("folder")}>
                  <FolderPlus />
                  New folder
                </button>
                <button className="dv-action" onClick={() => sheet("document")}>
                  <FilePlus />
                  New document
                </button>
                <button className="dv-action" onClick={() => sheet("link")}>
                  <Link2 />
                  Save link
                </button>
                <p>New files are sealed. Existing proofs keep their original seal.</p>
              </>
            )}
            {mode==="move" && selected && !share && <>
              <p>{selected.alias??selected.name}</p>
              {destination && <button className="dv-action" onClick={()=>browse(target?.parent??"")}><ArrowLeft/>Up one level</button>}
              <h3>{target?.alias??target?.name??"My Drive"}</h3>
              {latest.filter(item=>item.kind==="folder" && item.parent===destination && !item.readOnly && !destinations.has(item.id)).map(item=>
                <button key={item.id} className="dv-action" onClick={()=>browse(item.id)}><Folder/>{item.alias??item.name}<ChevronRight/></button>)}
              <button className="dv-primary" disabled={!!busy || destination===selected.parent} onClick={()=>relocate(selected,destination)}>Move here</button>
            </>}
            {mode === "rename" && e && !share && (
              <form onSubmit={event => {
                event.preventDefault();
                void run("Renaming…", async () => {
                  await d.rename(e, name);
                  show(null);
                  say("Renamed.");
                });
              }}>
                <input aria-label="Name" autoFocus required maxLength={200} value={name}
                  onFocus={ev => ev.currentTarget.select()} onChange={ev => label(ev.target.value)}/>
                <button className="dv-primary" disabled={!!busy || !name.trim()}>Save name</button>
              </form>
            )}
            {mode === "remove" && e && !share && (
              <>
                <p><strong>{e.alias ?? e.name}</strong>{e.kind === "folder" ? " and its contents" : ""} will move to Trash on both apps. Shared access ends. Copies already saved stay with their recipients.</p>
                <p>Restore anytime from Trash. Old links stay closed.</p>
                <button className="dv-primary" disabled={!!busy} onClick={() => run("Moving to Trash…", async () => {
                  await d.move(e, false);
                  if (folder && !d.entries().some(item => item.id === folder)) go("");
                  show(null);
                  say("Moved to Trash.");
                })}><Trash2/>Confirm move to Trash</button>
                <button className="dv-action" disabled={!!busy} onClick={close}>Cancel</button>
              </>
            )}
            {mode === "emptyTrash" && !share && (
              <>
                <p>{clearItems.length === 1 ? "This item" : "These " + clearItems.length + " items"} and any contents will leave Trash in both apps. You won’t be able to restore them from Drive.</p>
                <p>Sealed history and previously saved copies stay intact. Shared links stay closed.</p>
                <div className="dv-pair">
                  <button disabled={!!busy} onClick={()=>sheet("trash")}>Cancel</button>
                  <button className="dv-clear" disabled={!!busy || !clearItems.length} onClick={()=>run("Clearing Trash…",async()=>{
                    await d.emptyTrash(clearItems);
                    show(null);
                    say("Removed from Trash.");
                  })}><Trash2 size={17}/>Clear Trash</button>
                </div>
              </>
            )}
            {mode === "trash" && !share && (
              <>
                <p>{trash.length ? "Restore to the original folder. Sharing stays off." : "Trash is empty."}</p>
                {!!trash.length && <button className="dv-clear" disabled={!!busy} onClick={()=>{
                  reviewTrash(d.trashSelection(trash));
                  sheet("emptyTrash");
                }}><Trash2 size={17}/>Clear Trash</button>}
                {trash.map(item => (
                  <button key={item.id} className="dv-action" disabled={!!busy} aria-label={"Restore " + (item.alias ?? item.name)}
                    onClick={() => run("Restoring…", async () => {
                      await d.move(item, true);
                      show(null);
                      say("Restored. Share again to give access.");
                    })}>
                    {item.kind === "folder" ? <Folder/> : <FileIcon/>}
                    <span>{item.alias ?? item.name}<small>Restore</small></span><RotateCcw/>
                  </button>
                ))}
              </>
            )}
            {mode === "shareDrive" && root && d.grant && <>
              {d.grant.download && <button className="dv-action" onClick={()=>sheet("image",root)}><Download/>Save Drive image</button>}
              {!host.uid && onEnter && (d.grant.addMode === "anyone" || d.grant.addMode === "selected") &&
                <button className="dv-action" onClick={()=>run("Opening your ID…",()=>onEnter(d.grant!,true))}>
                  <Upload/>{d.grant.addMode==="anyone" ? "Continue to add files" : "Check upload access with your ID"}
                </button>}
              {host.uid && d.grant.canAdd && <>
                <p>Files you add to <strong>{root.alias ?? root.name}</strong> will be public to anyone with the link.</p>
                <button className="dv-action" disabled={!!busy} onClick={()=>choose("upload")}><Upload/>Upload files</button>
                <button className="dv-action" disabled={!!busy} onClick={()=>choose("select")}><Picture/>Add from Drive image</button>
                {!!choices.length && <>
                  <p>Choose the originals to share. The image stays on your device.</p>
                  {choices.map((item,i)=><label className="dv-scope" key={i}>
                    <input type="checkbox" checked={picked.has(i)} onChange={()=>markFiles(prev=>{
                      const next=new Set(prev); if(next.has(i))next.delete(i);else next.add(i);return next;
                    })}/><span>{item.name}<small>{format(item.file.size)}</small></span>
                  </label>)}
                  <button className="dv-primary" disabled={!picked.size || !!busy} onClick={()=>run("Adding files…",async()=>{
                    for(const i of picked){
                      const item=choices[i];
                      await d.add("file",item.name,root.id,item.file,undefined,true);
                    }
                    await d.changes();
                    chooseFiles([]);show(null);say("Added to the folder.");
                  })}>Add selected files</button>
                </>}
              </>}
              {onEnter && <button className="dv-action" onClick={()=>run("Opening Drive…",()=>onEnter({...d.grant!,title:root.alias??root.name}))}><HardDrive/>My Drive</button>}
            </>}
            {mode === "image" && <ImageStage drive={d} root={e}/>}
            {mode === "backup" && (
              <>
                <p>
                  Includes this device’s Drive index, files, revisions and Trash. Check for changes first to include
                  items added on other devices. Keep your backup private. Restore your own image or add a shared Drive image here. Existing files stay in place.
                </p>
                <button
                  className="dv-action"
                  onClick={() => sheet("image")}
                >
                  <Download />
                  Save Drive image
                </button>
                <button className="dv-action" onClick={() => choose("restore")}>
                  <Upload />
                  Restore from image
                </button>
                <button
                  className="dv-action"
                  onClick={() =>
                    run("Checking for changes…", async () => {
                      await d.pull();
                      await d.flush();
                      show(null);
                    })
                  }
                >
                  Check for changes
                </button>
                <button className="dv-action" onClick={() => sheet("trash")}><Trash2/>Trash</button>
              </>
            )}
            {mode === "document" && (
              <Suspense fallback={<p>Opening…</p>}>
                <Editor
                  name={name}
                  rename={label}
                  edit
                  busy={!!busy}
                  save={(title, v) =>
                    run("Sealing…", async () => {
                      const item = await d.add("document", title, folder, v, undefined, false, undefined, undefined, privateItem);
                      sheet("view", item);
                      sync();
                    })
                  }
                />
              </Suspense>
            )}
            {(mode === "link" || mode === "folder") && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void add(mode);
                }}
              >
                <input
                  aria-label="Name"
                  placeholder="Name"
                  required
                  maxLength={160}
                  value={name}
                  onChange={(ev) => label(ev.target.value)}
                />
                {mode === "link" && (
                  <>
                    <input
                      type="url"
                      placeholder="https://"
                      aria-label="URL"
                      required
                      value={text}
                      onChange={(ev) => change(ev.target.value)}
                    />
                    <p>Saving a link doesn’t change who can open the original site.</p>
                  </>
                )}

                <button className="dv-primary" disabled={!!busy}>
                  Save
                </button>
              </form>
            )}
            {e && mode === "options" && (
              <>
                {!e.readOnly && <Activity d={d} e={e} />}
                <button className="dv-action" onClick={() => open(e)}>
                  <Eye />
                  Open
                </button>
                {!e.readOnly && (
                  <button className="dv-action" onClick={() => sheet("share", e)}>
                    <Share2 />
                    Share
                  </button>
                )}
                {downloadable(e) && (
                  <button className="dv-action" onClick={() => get(e)}>
                    <Download />
                    Download original
                  </button>
                )}
                <button className="dv-action" onClick={() => sheet("history", e)}>
                  <History />
                  Version history
                </button>
                {!share && <button className="dv-action" onClick={()=>{browse(e.parent);sheet("move",e);}}><Folder/>Move</button>}
                {!share && (
                  <button className="dv-action" onClick={() => {sheet("rename", e); label(e.alias ?? e.name);}}>
                    <Pencil/>Rename
                  </button>
                )}
                {!share && (
                  <button className="dv-action" onClick={() => sheet("remove", e)}>
                    <Trash2/>Move to Trash
                  </button>
                )}
                {!e.readOnly && e.kind === "file" && host.transfer && (
                  <button className="dv-action" onClick={() => sheet("transfer", e)}>
                    <HandCoins />
                    Transfer ownership
                  </button>
                )}
              </>
            )}
            {mode === "options" && e?.kind === "file" && !e.readOnly && host.brand === "Bankeiz" && (
              <button
                className="dv-action"
                onClick={() =>
                  run("Preparing…", async () => {
                    await d.flush(new Set([e.id]));
                    location.assign("https://receiz.com/drive?transfer=" + e.id);
                  })
                }
              >
                <HandCoins />
                Transfer in Receiz
                <ArrowUpRight />
              </button>
            )}
            {mode === "history" &&
              e &&
              lineage(e, all).map((row) => (
                <button className="dv-action" key={row.sha} onClick={() => sheet("view", row)}>
                  <History />
                  <span>
                    {row.author}
                    <small>
                      {new Date(row.at).toLocaleString()} · {row.sha.slice(0, 12)}
                    </small>
                  </span>
                </button>
              ))}
            {mode === "view" && e && (
              <>
                {comments(e)}
                {latest.some((x) => x.id === e.id && x.sha !== e.sha) && (
                  <button
                    className="dv-action"
                    onClick={() => {
                      if (
                        !document.querySelector(".dv-office[data-dirty=true]") ||
                        confirm("Discard your draft and open the latest save?")
                      )
                        open(latest.find((x) => x.id === e.id)!);
                    }}
                  >
                    Another version is available · Open
                  </button>
                )}
                <Viewer
                  sharedDownload={share && (e.kind === "file" || e.kind === "document") ? () => get(e) : undefined}
                  canDownload={downloadable(e)}
                  key={e.sha}
                  d={d}
                  e={e}
                  edit={!e.readOnly && (!share || d.grant?.access === "edit")}
                  currentVersion={latest.some((x) => x.id === e.id && x.sha === e.sha)}
                  busy={!!busy}
                  history={() => {
                    if (
                      !document.querySelector(".dv-office[data-dirty=true]") ||
                      confirm("Discard unsaved changes?")
                    )
                      sheet("history", e);
                  }}
                  save={(v) =>
                    run("Sealing revision…", async () => {
                      const item = await d.add("document", e.name, e.parent, v, e);
                      sheet("view", item);
                      sync();
                    })
                  }
                />
                {!share &&
                  (!e.readOnly || e.reuse) &&
                  (e.kind === "document" ||
                    (e.kind === "file" && /\.(docx|xlsx|pdf|txt|csv|md)$/i.test(e.name))) && (
                    <button
                      className="dv-action"
                      onClick={() =>
                        run("Creating a separate version…", async () => {
                          const item = await d.fork(e);
                          sheet("view", item);
                          sync();
                        })
                      }
                    >
                      <FilePlus />
                      Create my version
                    </button>
                  )}
              </>
            )}
            {mode === "transfer" && e && (
              <>
                <p>Send the original to its new owner. You keep the earlier proof. This cannot be undone.</p>
                <input
                  placeholder="Receiving address"
                  value={who}
                  onChange={(ev) => {
                    copy("");
                    invite(ev.target.value);
                  }}
                />
                <button
                  className="dv-primary"
                  disabled={!who || !!busy}
                  onClick={() =>
                    run("Preparing transfer…", async () => {
                      const file = await host.transfer!(await d.open(e), who);
                      download(file, file.name);
                      say("Transfer sealed. Deliver this exact file to the recipient.");
                    })
                  }
                >
                  Confirm transfer
                </button>
              </>
            )}
            {mode === "share" && e && (
              <>
                <p>Links include version history and future revisions. Downloads include a recoverable Drive image.</p>
                {e.kind === "folder" && !url && <label className="dv-scope">
                  <input type="checkbox" checked={!!options.live} onChange={ev=>configure({...options,live:ev.target.checked})}/>
                  <span>Include new files and folders<small>Private items stay excluded.</small></span>
                </label>}
                {e.parent && rights(e).some(g=>g.root !== e.id) &&
                  <button className="dv-action" onClick={()=>run("Updating…",async()=>{
                    if (!confirm("Exclude this item and its contents from all parent folder links? Direct links will still work.")) return;
                    await d.exclude(e.id); copy(""); say("Excluded from parent folder links.");
                  })}><LockKeyhole/>Exclude from folder links</button>}
                {rights(e).map((g) => (
                  <div key={g.id}>
                  <div className="dv-pair dv-grant">
                    {g.root === e.id && e.kind === "folder" && !g.live && (
                      <button onClick={()=>run("Updating…", async()=>{
                        if (!confirm("Share all current and future non-private items through this link?")) return;
                        await d.followFolder(g.id);
                        say("Folder updates enabled.");
                      })}>Enable updates</button>
                    )}
                    <button onClick={() => copy(shareLink(g.id))}>
                      {g.recipient || "Anyone with link"} · {g.access}{g.live ? " · Live" : ""}
                    </button>
                    {g.root === e.id && (
                      <button
                        onClick={() =>
                          run("Removing…", async () => {
                            await d.revoke(g.id);
                            copy("");
                          })
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {g.root===e.id && g.live && g.access==="public" &&
                    <ContributorSettings key={g.addRevision??0} link={g} busy={!!busy} apply={(mode,people)=>run("Updating…",async()=>{
                      await d.contributors(g,mode,people);
                      say("Upload access updated.");
                    })}/>}
                  </div>
                ))}
                <button
                  className="dv-action"
                  onClick={() => {
                    copy("");
                    permit("view");
                  }}
                >
                  <Users />
                  Specific people{role !== "public" && <Check />}
                </button>
                {role !== "public" && (
                  <>
                    <p>Send a link in Messages with the usual notification.</p>
                    <input
                      aria-label="Email or @username"
                      placeholder="Email or @username"
                      value={who}
                      onChange={(ev) => {
                        copy("");
                        invite(ev.target.value);
                      }}
                    />
                    <div className="dv-pair">
                      <button
                        aria-pressed={role === "view"}
                        onClick={() => {
                          copy("");
                          permit("view");
                        }}
                      >
                        Can view
                      </button>
                      {["document", "folder", "file"].includes(e.kind) && (
                        <button
                          aria-pressed={role === "edit"}
                          onClick={() => {
                            copy("");
                            permit("edit");
                          }}
                        >
                          Can edit
                        </button>
                      )}
                    </div>
                    {role === "edit" && (
                      <p>Editors can save new versions of supported documents. Originals stay intact.</p>
                    )}
                  </>
                )}
                <button
                  className="dv-action"
                  onClick={() => {
                    copy("");
                    configure({live:options.live});
                    retry("");
                    permit("public");
                  }}
                >
                  <Globe />
                  Anyone with the link{role === "public" && <Check />}
                </button>
                <details className="dv-settings">
                  <summary>Sharing options</summary>
                  {(
                    [
                      ["download", "Allow downloads"],
                      ["keep", "Allow a read-only copy in Drive"],
                      ["reuse", "Allow a separate version with credit"],
                      [
                        "discussion",
                        role === "public" ? "Public notes from signed-in people" : "Private notes",
                      ],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key}>
                      <input
                        type="checkbox"
                        checked={!!options[key]}
                        onChange={(ev) => {
                          const checked = ev.target.checked;
                          copy("");
                          configure({
                            ...options,
                            [key]: checked,
                            ...(key === "reuse" && checked
                              ? { keep: true }
                              : key === "keep" && !checked
                                ? { reuse: false }
                                : {}),
                          });
                        }}
                      />
                      {label}
                    </label>
                  ))}
                  <p>
                    Drive sends the sealed file to the viewer’s device. They may still capture or copy
                    it. A saved copy is included in Drive backups. Removing access cannot recall copies.
                  </p>
                </details>
                <button className="dv-action" onClick={() => show("preview")}>
                  <Eye />
                  Preview as recipient
                </button>
                {url ? (
                  <>
                    <input aria-label="Share link" readOnly value={url} onFocus={(ev) => ev.target.select()} />
                    <button
                      className="dv-primary" data-copied={copied || undefined} aria-live="polite"
                      onClick={async () => {
                        try { await navigator.clipboard.writeText(url); setCopied(true); }
                        catch { setCopied(false); say("Select the link above and copy it manually."); }
                      }}
                    >
                      {copied ? <><Check/> Copied</> : "Copy link"}
                    </button>
                    {unsent && url === shareLink(unsent) && (
                      <button
                        disabled={!!busy}
                        onClick={() =>
                          run("Sending…", async () => {
                            await d.retryMessage(unsent);
                            retry("");
                            say("Shared in Messages.");
                          })
                        }
                      >
                        Retry message
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    className="dv-primary"
                    disabled={!!busy || (role !== "public" && !who.trim())}
                    onClick={() =>
                      run("Sharing…", async () => {
                        const result = await d.shareWith(e, who, role, options);
                        copy(shareLink(result.grant.id));
                        retry(role !== "public" && !result.notified ? result.grant.id : "");
                        say(
                          role === "public"
                            ? "Anyone with this link can view."
                            : result.notified
                              ? "Shared in Messages."
                              : "Shared in Drive. Message delivery was not confirmed. Retry or copy the link.",
                        );
                      })
                    }
                  >
                    {role === "public" ? "Create public link" : "Share " + e.kind}
                  </button>
                )}
              </>
            )}
            {mode === "preview" && e && (
              <>
                <h2>{e.alias ?? e.name}</h2>
                <p>
                  {role === "public" ? "Anyone with the link" : who || "Invited people"} ·{" "}
                  {role === "edit"
                    ? "Can edit documents"
                    : options.download
                      ? "View and download"
                      : "View only"}
                </p>
                {latest
                  .filter((item) => descendants(e.id, latest).has(item.id))
                  .map((row) => (
                    <p key={row.sha}>{row.alias ?? row.name}</p>
                  ))}
                <button onClick={() => show("share")}>Back to sharing</button>
              </>
            )}
          </Sheet>
        )}
      </div>
    </section>
  );
}
