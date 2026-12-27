"use client";
import { createPortal } from "react-dom";
import { lazy, Suspense, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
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
  content,
  descendants,
  heads,
  lineage,
  type Entry,
  type Options,
  type Grant,
  type Host,
  type Opened,
} from "./model";
import { createDrive, download, format } from "./engine";
import driveStyles from "./drive.css?inline";
import {openDrive,followDriveLink} from "./navigation";

import { FilePreview } from "./FilePreview";
const Editor = lazy(() => import("./Editor"));
type Engine = ReturnType<typeof createDrive>;
function useOriginal(d: Engine, e: Entry, visible = true) {
  const [item, set] = useState<{ original: Opened; body: string; url: string } | null>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    if (!visible) {
      queueMicrotask(() => set(null));
      return;
    }
    let live = true,
      url = "";
    d.open(e)
      .then(async (original) => {
        const body = await content(e, original.payload);
        if (live) {
          url = URL.createObjectURL(original.payload.slice(0, original.payload.size, original.type));
          set({ original, body, url });
        }
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [d, e, visible]);
  return { item: visible ? item : null, error };
}
function Thumb({ d, e }: { d: Engine; e: Entry }) {
  const photo = /\.(png|jpe?g|webp|gif|avif)$/i.test(e.name);
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!photo || !ref.current || e.size >= 8000000) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: "120px",
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [photo, e.size]);
  const { item } = useOriginal(d, e, visible);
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
        <img alt="" src={item.url} />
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
  | "backup";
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
  canDownload,
}: {
  d: Engine;
  canDownload: boolean;
  e: Entry;
  edit: boolean;
  currentVersion: boolean;
  busy: boolean;
  save: (body: string) => Promise<void>;
  history: () => void;
}) {
  const { item, error } = useOriginal(d, e);

  if (error) return <p role="alert">Could not verify this original. Reopen it from its source.</p>;
  if (!item) return <p role="status">Checking the original…</p>;
  const { original: o, url, body } = item;
  return (
    <>
      {e.kind === "document" ||
      (e.kind === "file" && (edit || !/\.(txt|md)$/i.test(o.name)) && /\.(docx|xlsx|pdf|txt|csv|md)$/i.test(o.name) && o.payload.size <= 12582912) ? (
        <Suspense fallback={<p>Opening…</p>}>
          <Editor
            canDownload={canDownload}
            name={e.name}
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
        <img className="dv-picture" src={url} alt={e.name} />
      ) : o.type.startsWith("audio/") ? (
        <audio controls src={url} />
      ) : o.type.startsWith("video/") ? (
        <video controls playsInline src={url} />
      ) : <FilePreview original={o}/>}
      <details className="dv-record"><summary><BadgeCheck size={17}/> Verified original</summary>

      {o.owner && <p>Owner · {o.owner}</p>}
      <p>
        Sealed · {o.sealedAt ? new Date(o.sealedAt).toLocaleString() : "See original"}
        <br />
        Added · {new Date(e.at).toLocaleString()}
      </p>
      {o.pulse && <small>Kai {o.pulse}</small>}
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
      {canDownload && (
        <>
          <button
            className="dv-action"
            onClick={() => {
              d.visit(e, "download");
              download(o.file, o.file.name);
            }}
          >
            <Download />
            Download sealed original
          </button>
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
      )}
      <button className="dv-action" onClick={history}>
        <History />
        Version history
      </button>
    </>
  );
}
export default function Drive({host,personal,active=true,share=new URLSearchParams(location.search).get("share")||"",onAccount}:{
  host:Host; personal?:Engine; active?:boolean; share?:string; onAccount?:()=>void;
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
    pick = useRef<"restore" | "upload" | "proof">("upload"),
    lock = useRef(false);
  const [options, configure] = useState<Options>({});
  const drafts = new Set(d.drafts());
  const all = d.entries(),
    latest = heads(all.filter((item) => !drafts.has(item)))
      .filter((e) => e.kind !== "note")
      .sort((a, b) => b.at - a.at);
  const root = latest.find((e) => e.id === d.grant?.root),
    current = latest.find((e) => e.id === (folder || root?.id));
  const folders = latest.filter((e) => e.kind === "folder" && e.parent === folder);
  const filtered = latest.filter((e) =>
    query ? e.name.toLowerCase().includes(query.toLowerCase()) : e.parent === folder && e.kind !== "folder",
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
    queueMicrotask(()=>{if(live&&!opened.current)sync();});
    window.addEventListener("online",sync);
    return ()=>{live=false;window.removeEventListener("online",sync);};
  },[active,d,share]);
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
    if (!active || !watching) return;
    let stopped = false,
      running = false;
    async function poll() {
      if (stopped || running || document.hidden || !navigator.onLine) return;
      running = true;
      try {
        await d.changes();
      } catch {
        if (!stopped && share) say("Cannot check for updates. Your open copy has been kept.");
      } finally {
        running = false;
      }
    }
    const timer = setInterval(poll, 4500);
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
    file.current!.multiple = kind !== "restore";
    file.current!.click();
  };
  const upload = (files: File[], action: typeof pick.current) =>
    run(action === "restore" ? "Checking backup…" : "Saving originals…", async () => {
      let saved = 0;
      try {
        for (const f of files) {
          if (action === "restore") await d.restore(f);
          else await d.add("file", f.name, folder, f, undefined, action === "proof", undefined, undefined, privateItem);
          saved++;
        }
      } finally {
        if (saved) sync();
      }
      show(null);
      say(action === "restore" ? "Drive restored." : "Saved on this device.");
    });
  const shareLink = (id: string) => location.origin + "/drive?share=" + id;
  const get = (e: Entry) =>
    run("Preparing download…", async () => {
      if (!downloadable(e)) throw Error("This is view only.");
      d.visit(e, "download");
      if (e.kind === "folder")
        download(new Blob([new Uint8Array(await d.archive(e,false,working))], { type: "application/zip" }), e.name + ".zip");
      else {
        const o = await d.open(e);
        if (share && e.kind === "document") {
          const { decode, mime } = await import("./office");
          const { type, bytes } = decode(await content(e, o.payload));
          download(new Blob([new Uint8Array(bytes)], { type: mime[type] }), e.name);
        } else if (share && e.kind === "file") download(o.payload, o.name);
        else download(o.file, o.file.name);
      }
    });
  const open = (e: Entry) => {
    d.visit(e, "open");
    if (e.kind === "folder") {
      go(e.id);
      search("");
      layout(true);
      show(null);
    } else { void d.open(e).catch(() => {}); sheet("view", e); }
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
  function row(e: Entry) {
    return (
      <article key={e.sha}>
        <button className="dv-row" onClick={() => open(e)}>
          {e.kind === "folder" ? (
            <span className="dv-thumb" data-format="folder"><Folder/></span>
          ) : (
            <Thumb e={e} d={d} />
          )}
          <span>
            <strong>{e.name}</strong>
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
                  : /\.html?$/i.test(e.name) ? "Interactive" : e.kind === "folder" ? heads(all).filter(item=>item.kind!=="note" && item.parent===e.id).length + " items" : e.name.split(".").pop()?.toUpperCase() || "File"
                : menu(e)}
            </small>
          </span>
        </button>
        {(!share || downloadable(e)) && (
          <button
            aria-label={(share ? "Download " : "Options for ") + e.name}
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
    options: e?.name || "Options",
    share: "Share " + (e?.name || ""),
    view: e?.name || "Original",
    history: "Version history",
    transfer: "Transfer ownership",
    preview: "Recipient preview",
    backup: "Drive image",
  };
  const landing = !!share;
  const imageAction = share && grantImage();
  function grantImage(){
    if (!root || !d.grant?.download) return null;
    return <button className="dv-image-save" disabled={!!busy} aria-label="Save shared Drive image" title="Save shared Drive image"
      onClick={()=>run("Saving Drive image…",async()=>{
        d.visit(root,"download");
        await d.backup(root,working);
        say("Drive image ready. Restore it in Drive to open this copy.");
      })}><HardDrive size={22}/></button>;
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
                Download local copy · {item.name} · {new Date(item.at).toLocaleString()}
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
                <h1>{current?.name}</h1>
                <p>{d.grant?.sender && !/^(Bankeiz|Receiz) member$/.test(d.grant.sender) && <>Shared by {d.grant.sender} · </>}
                  {visible.length} {visible.length === 1 ? "item" : "items"} · {d.grant?.access === "edit" ? "Can edit" : d.grant?.download ? "View and download" : "View only"}
                </p>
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
              <button className="dv-action" onClick={() => host.uid ? openDrive() : onAccount?.()}>
                <HardDrive />
                My Drive
              </button>
            </>
          ) : (
            <h1>{ready ? "Access required" : "Shared with you"}</h1>
          )
        ) : (
          <>
            {!!folder && (
              <button onClick={back}>
                <ArrowLeft size={17} />
                Back
              </button>
            )}
            <header>
              <h1>{current?.name || "Drive"}</h1>
              <div>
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
                    <div key={f.id} className="dv-folder">
                      <button onClick={() => open(f)}>
                        <img alt="" src={i % 2 ? "/drive-assets/personal.webp" : "/drive-assets/studio.webp"} />
                        <strong>{f.name}</strong>
                        <small>{menu(f)}</small>
                      </button>
                      <button aria-label={"Options for " + f.name} onClick={() => sheet("options", f)}>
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
                    {g.sender} · {g.access === "edit" ? "Can edit" : "Can view"}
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
                    d.grants.filter(g=>g.items.includes(folder)).some(g=>g.live && g.access==="public") ? "New items will be public" : "New items follow live folder links"}</small></span>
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
            {mode === "backup" && (
              <>
                <p>
                  Includes this device’s Drive index, files and revisions. Check for changes first to include
                  items added on other devices. Keep the original PNG private. Anyone with the image can extract
                  its contents. Sharing permissions stay separate.
                </p>
                <button
                  className="dv-action"
                  onClick={() =>
                    run("Checking all originals…", async () => {
                      await d.backup();
                      show(null);
                    })
                  }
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
                  <div className="dv-pair dv-grant" key={g.id}>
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
                    Drive sends the file to the viewer’s device for verification. They may still capture or copy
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
                <h2>{e.name}</h2>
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
                    <p key={row.sha}>{row.name}</p>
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
