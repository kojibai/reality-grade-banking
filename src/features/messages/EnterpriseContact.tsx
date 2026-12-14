import {lazy,Suspense,useCallback,useState,useRef,useEffect,useLayoutEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {CallPortal} from './CallPortal';
import {MessageCircle,Phone,PhoneOff,Minimize2,X} from 'lucide-react';
import {StorefrontTwin} from '../../checkout/StorefrontTwin';
import {InlineOpening} from '../../components/InlineOpening';
import {Sheet} from '../../components/Sheet';
import {beginProfileAccountAction} from '../../receiz/profile-actions';

const ProfileBooking=lazy(()=>import('../../public-explorer/ProfileBooking').then(m=>({default:m.ProfileBooking})));
const bj={userId:'eecb99a0-9c6a-4e89-813b-f76331ea9c41',username:'bjklock',displayName:'BJ Klock',avatarUrl:null};

export function EnterpriseContact(){
 const [view,setView]=useState<'book'|null>(null);
 const close=useCallback(()=>setView(null),[]);
 return <section className="bank-enterprise" aria-label="Enterprise">
  <strong>Enterprise</strong>
  <p>Planning a rollout across teams? Message BJ directly or talk to his Twin by text or call.</p>
  <button type="button" className="secondary-button" onClick={()=>beginProfileAccountAction('messages',bj)}>
   <MessageCircle size={16} aria-hidden="true"/>Message BJ Klock
  </button>
  <div>
   <button type="button" className="subtle-link" aria-haspopup="dialog" onClick={openTwin}><Phone size={15} fill="currentColor" aria-hidden="true"/>Talk to BJ’s Twin</button>
   <button type="button" className="subtle-link" aria-haspopup="dialog" onClick={()=>setView('book')}>Book a time</button>
  </div>
  {view==='book'&&<Suspense fallback={<Sheet title="Book a time" navigation="back" onClose={close}><InlineOpening label="Opening BJ’s calendar"/></Sheet>}>
   <ProfileBooking userId={bj.userId} username={bj.username} owner={bj} active onClose={close}/>
  </Suspense>}
 </section>;
}

// A single on-demand host outlives client navigation. Only the controls move.
// Reparenting the frame would destroy its media, voice turn and chat session.
let restoreTwin: (() => void) | undefined;

function openTwin() {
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
  const show = (mini: boolean) => root.render(<TwinDialog mini={mini} close={close} minimize={() => show(true)} />);
  restoreTwin = () => show(false);
  restoreTwin();
}

function TwinDialog({ mini, close, minimize }: { mini: boolean; close: () => void; minimize: () => void }) {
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
    <button type="button" aria-label="Restore BJ’s Twin" onClick={() => restoreTwin?.()}>
      <Phone size={15} fill="currentColor" aria-hidden="true" />{inCall ? "BJ’s Twin · In call" : "BJ’s Twin"}
    </button>
    <button type="button" aria-label={inCall ? "End Twin call" : "Close Twin"} onClick={close}>
      {inCall ? <PhoneOff size={17}/> : <X size={17}/>}
    </button>
  </aside>;

  return <>
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); close(); }} aria-label="BJ Klock’s Live Twin"
      className="bank-bj-dialog" data-call={inCall}>
      <header>
        <button type="button" aria-label="Minimize Twin" onClick={minimize}><Minimize2 size={19}/></button>
        BJ Klock’s Live Twin
        <button type="button" aria-label={inCall ? "End Twin call" : "Close Twin"} onClick={close}>
          {inCall ? <PhoneOff size={18}/> : <X size={19}/>}
        </button>
      </header>
      <div>
        {(stage === "opening" || stage === "waiting") && <span role="status">
          {stage === "opening" ? "Opening BJ’s Twin…" : "Still connecting. You can close this and message BJ directly."}
        </span>}
        <StorefrontTwin username={bj.username} seller={bj.displayName} onDismiss={close} onStage={setStage}/>
      </div>
    </dialog>
    {mini && <CallPortal inlineHost={inline} expanded={false}>{controls}</CallPortal>}
  </>;
}
