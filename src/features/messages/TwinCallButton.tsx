import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Minimize2, Phone, PhoneOff, X } from "lucide-react";
import { CallPortal } from "./CallPortal";
import { StorefrontTwin } from "../../checkout/StorefrontTwin";
import "./twin-call.css";

type Target = { username: string; name: string; own?: boolean };

export function TwinCallButton({ username, name, own, compact, className }: Target & { compact?: boolean; className?: string }) {
  if (!username || username === "." || username === "..") return null;
  const label = own ? "Call your Twin" : "Call " + name + "’s Twin";
  const size = compact ? 32 : 44;
  return <button type="button" className={className} aria-label={label} title={label} aria-haspopup="dialog"
    style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0, border: 0,
      width: size, minWidth: size, height: size, minHeight: size, borderRadius: "50%", flex: "none",
      color: "white", background: "linear-gradient(145deg,#23c974,#079957)", cursor: "pointer" }}
    onClick={() => openTwin({ username, name, own })}>
    <Phone size={compact ? 15 : 19} fill="currentColor" aria-hidden="true" />
  </button>;
}

// A single on-demand host outlives client navigation. Only the controls move.
// Reparenting the frame would destroy its media, voice turn and chat session.
let restoreTwin: (() => void) | undefined;

function openTwin(target: Target) {
  if (restoreTwin) return restoreTwin();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const close = () => {
    if (!restoreTwin) return;
    restoreTwin = undefined;
    window.removeEventListener("pagehide", close);
    root.unmount();
    host.remove();
  };
  window.addEventListener("pagehide", close);
  const show = (mini: boolean) => root.render(<TwinDialog target={target} mini={mini} close={close} minimize={() => show(true)} />);
  restoreTwin = () => show(false);
  restoreTwin();
}

function TwinDialog({ target, mini, close, minimize }: { target: Target; mini: boolean; close: () => void; minimize: () => void }) {
  const { username, name, own } = target;
  const title = own ? "Your Twin" : name + "’s Twin";
  const dialog = useRef<HTMLDialogElement>(null);
  const [stage, setStage] = useState<"opening" | "waiting" | "ready" | "call">("opening");
  const inCall = stage === "call";
  useLayoutEffect(() => {
    const modal = dialog.current!;
    if (mini) modal.close();
    else if (!modal.open) modal.showModal();
  }, [mini]);

  useEffect(() => {
    if (stage !== "opening") return;
    const timer = window.setTimeout(() => setStage(s => s === "opening" ? "waiting" : s), 8000);
    return () => window.clearTimeout(timer);
  }, [stage]);

  const inline = useRef<HTMLDivElement>(null);

  const controls = <aside className="bank-bj-mini" aria-label="Minimized Twin">
    <button type="button" aria-label={"Restore " + title} onClick={() => restoreTwin?.()}>
      <Phone size={15} fill="currentColor" aria-hidden="true" /><span style={{ maxWidth: "52vw", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}{inCall && " · In call"}</span>
    </button>
    <button type="button" aria-label={inCall ? "End Twin call" : "Close Twin"} onClick={close}>
      {inCall ? <PhoneOff size={17}/> : <X size={17}/>}
    </button>
  </aside>;

  return <>
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); close(); }} aria-label={title}
      className="bank-bj-dialog" data-call={inCall || stage === "opening"}>
      <header>
        <button type="button" aria-label="Minimize Twin" onClick={minimize}><Minimize2 size={19}/></button>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</span>
        <button type="button" aria-label={inCall ? "End Twin call" : "Close Twin"} onClick={close}>
          {inCall ? <PhoneOff size={18}/> : <X size={19}/>}
        </button>
      </header>
      <div>
        {(stage === "opening" || stage === "waiting") && <span role="status">
          {stage === "opening" ? "Opening " + title + "…" : "Still connecting. Close to return."}
        </span>}
        <StorefrontTwin username={username} seller={name} startCall onDismiss={close} onStage={setStage}/>
      </div>
    </dialog>
    {mini && <CallPortal inlineHost={inline} expanded={false}>{controls}</CallPortal>}
  </>;
}
