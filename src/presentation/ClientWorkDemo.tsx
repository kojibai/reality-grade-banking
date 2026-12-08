import {useRef,useState,useSyncExternalStore} from 'react';
import {ArrowLeft,ArrowUpRight,ChevronDown,FileText,MessageSquare,PanelRightOpen,Sparkles} from 'lucide-react';
import {clientWorkScenarios} from '../content/client-work-scenarios.mjs';
import {MessageNavigation} from '../features/messages/MessageNavigation';
import {WorkspaceHeader,type RelationshipWorkspaceTab} from '../features/messages/WorkspaceHeader';
import {MessageComposer,TypingBubble} from '../features/messages/MessagePresentation';
import {RelationshipWorkView,RelationshipContextView} from '../features/messages/RelationshipWorkspaceViews';
import {ProposalComposer} from '../features/messages/proposals/ProposalComposer';
import {DocumentComposer} from '../features/messages/documents/DocumentComposer';
import {DocumentFilePreview} from '../features/messages/documents/DocumentTermsView';
import type {MessageCreateKind} from '../features/messages/MessageCreateMenu';
import {createClientWorkSession,type ClientWorkIntent,type ExampleMessage} from './client-work-session';
import '../features/messages/messages.css';
import '../features/messages/relationship-workspace.css';
import './client-work-demo.css';
export type ClientWorkDemoProps={scenarioId?:string;intent?:ClientWorkIntent;idPrefix?:string};
type View='thread'|'workspace'|'composer'|'inbox'|'delivery';
const noop=()=>{};
/** The same first React tree is server rendered and hydrated. All state is page-local. */
export function ClientWorkDemo({scenarioId,intent='proposal',idPrefix='client-work-example'}:ClientWorkDemoProps){
 const [session]=useState(createClientWorkSession),[selected,setSelected]=useState(()=>session.scenario(scenarioId).content.id);
 useSyncExternalStore(session.subscribe,session.snapshot,session.snapshot);
 const record=session.scenario(selected),content=record.content,state=record.snapshot();
 const [view,setView]=useState<View>('thread'),[tab,setTab]=useState<RelationshipWorkspaceTab>('twin'),[query,setQuery]=useState(''),[filter,setFilter]=useState('all');
 const [editor,setEditor]=useState<MessageCreateKind>('proposal'),[opened,setOpened]=useState<Array<{scenarioId:string;kind:MessageCreateKind}>>([]),thread=useRef<HTMLDivElement>(null);
 const clientLabel=content.client.company?content.client.name+' · '+content.client.company:content.client.name;
 const preferred:MessageCreateKind=['proposal','invoice','document','agreement'].includes(intent)?intent as MessageCreateKind:'proposal';
 function choose(id:string){setSelected(id);setView('thread');setQuery('');setFilter('all');}
 function create(kind:MessageCreateKind){setOpened(rows=>rows.some(row=>row.scenarioId===selected&&row.kind===kind)?rows:[...rows,{scenarioId:selected,kind}]);setEditor(kind);setView('composer');}
 function openMessage(id:string){setView('thread');queueMicrotask(()=>{const element=thread.current?.querySelector<HTMLElement>('[data-example-message="'+id+'"]');element?.scrollIntoView?.({block:'nearest',behavior:'smooth'});element?.focus({preventScroll:true});});}
 const work=state.messages.filter(message=>message.file).map(message=>({messageId:message.id,kind:message.kind??'document',title:message.body.replace('Example draft · ',''),detail:'Plain example draft · Review in the conversation'}));
 const sources=state.messages.filter(message=>!query.trim()||message.body.toLowerCase().includes(query.trim().toLowerCase())).map(message=>({id:message.id,by:message.author==='client'?content.client.name:'You',date:'Example conversation',body:message.body}));
 function message(row:ExampleMessage){return <div key={row.id} data-example-message={row.id} tabIndex={-1} className={row.author==='you'?'bank-message-own':'bank-message-other'}><small className="bank-message-sender">{row.author==='client'?content.client.name:'You'} · Example</small><p>{row.body}</p>{row.file&&<DocumentFilePreview file={row.file} example/>}<small className="client-work-message-time">{row.file?'Plain draft · Not sent':'Local example message'}</small></div>;}
 return <section data-client-work-demo className="client-work-demo" aria-label="Interactive client work example" id={idPrefix}>
  <div className="client-work-demo-controls">
   <label className="client-work-demo-picker" htmlFor={idPrefix+'-scenario'}>
    <span>Choose your work</span>
    <span className="client-work-demo-field">
     <select id={idPrefix+'-scenario'} value={selected} onChange={event=>choose(event.target.value)}>{clientWorkScenarios.map(scenario=><option key={scenario.id} value={scenario.id}>{scenario.title}</option>)}</select>
     <ChevronDown size={18} aria-hidden="true"/>
    </span>
   </label>
   <p className="client-work-demo-disclosure">Fictional clients and scripted Twin replies. Your drafts stay on this page.</p>
  </div>
  <div className="product-screen client-work-demo-screen"><aside className="client-work-demo-sidebar" aria-label="Example conversations"><div><MessageSquare size={18}/><strong>Messages</strong><small>Your client relationships</small></div>{clientWorkScenarios.map(scenario=><button type="button" key={scenario.id} aria-current={selected===scenario.id?'page':undefined} onClick={()=>choose(scenario.id)}><span className="client-work-demo-avatar">{scenario.client.name.split(' ').map(word=>word[0]).slice(0,2).join('')}</span><span><strong>{scenario.client.name}</strong><small>{scenario.title}</small></span></button>)}<a href="/#account/messages">Use with your own clients<ArrowUpRight size={14}/></a></aside>
   <div className="bank-messaging client-work-demo-main">
    <MessageNavigation twinFirst={false} mode={view==='workspace'?'twin':'inbox'} organizing={false} hasOrganizer={false} onWarmOrganizer={noop} onOrganizer={noop} onView={next=>{setView(next==='twin'?'workspace':'thread');if(next==='twin')setTab('twin');}} onNew={()=>setView('inbox')}/>
    <div className="client-work-demo-panel" hidden={view!=='inbox'}><h3>Choose an example conversation</h3><p>Each fictional brief starts with different scope, prices and deliverables.</p><div className="client-work-demo-mobile-list">{clientWorkScenarios.map(scenario=><button type="button" key={scenario.id} onClick={()=>choose(scenario.id)}><strong>{scenario.client.name}</strong><span>{scenario.title}</span><ArrowUpRight size={15}/></button>)}</div></div>
    <div className="client-work-demo-thread" hidden={view!=='thread'}>
     <header className="bank-thread-toolbar"><button type="button" onClick={()=>setView('inbox')} aria-label="Back to messages"><ArrowLeft size={17}/><span>Messages</span></button><div><strong>{clientLabel}</strong><small>{content.title} · Example</small></div><button type="button" aria-label="Open Workspace" onClick={()=>{setView('workspace');setTab('twin');}}><PanelRightOpen size={18}/><span>Workspace</span></button></header>
     <div className="bank-conversation-scroll bank-thread-messages" ref={thread}>{state.messages.map(message)}<div className="client-work-demo-next"><span>From this brief to a useful next step</span><button type="button" className="bank-proposal-twin" onClick={()=>{setView('workspace');setTab(intent==='management'?'work':'twin');}}><Sparkles size={16}/>Open Workspace</button><button type="button" className="secondary-button" onClick={()=>create(preferred)}><FileText size={16}/>{preferred==='agreement'?'Draft agreement':'Draft '+preferred}</button></div></div>
     <MessageComposer draft={state.messageDraft} setDraft={record.setMessageDraft} submit={event=>{event.preventDefault();record.addMessage();}} placeholder="Message…" busy={false} maxLength={16384} onCreate={create}/><p className="bank-messaging-caption">Add a message to this local example. Nothing is delivered.</p>
    </div>
    <div className="client-work-demo-workspace" hidden={view!=='workspace'}>
     <WorkspaceHeader title={clientLabel} tab={tab} onTab={setTab} onBack={()=>setView('thread')}/>
     <div className="client-work-demo-twin" hidden={tab!=='twin'}><div className="bank-conversation-scroll bank-thread-messages"><p className="client-work-demo-twin-label">Your Twin · Scripted example</p>{state.twin.map(row=>row.author==='you'?<div key={row.id} className="bank-message-own"><p>{row.body}</p></div>:<TypingBubble key={row.id} name="Your Twin · Scripted example" text={row.body}/>)}<div className="client-work-demo-actions"><button type="button" className="bank-proposal-twin" onClick={()=>create(preferred)}><FileText size={16}/>Edit {preferred} draft</button><button type="button" onClick={()=>{record.prepareReply();setTab('work');}}>Prepare a reply<ArrowUpRight size={15}/></button></div></div><MessageComposer draft={state.twinDraft} setDraft={record.setTwinDraft} submit={event=>{event.preventDefault();record.askTwin();}} placeholder="Ask your Twin…" busy={false} maxLength={2400} onCreate={create}/><p className="bank-messaging-caption">Scripted responses in this example. Your prompt stays local.</p></div>
     <div className="bank-relationship-panels" hidden={tab==='twin'}><section hidden={tab!=='work'} aria-label="Relationship work"><RelationshipWorkView example title={content.client.name} idPrefix={idPrefix} draft={state.messageDraft} onDraft={record.setMessageDraft} onSend={()=>{record.addMessage();setView('thread');}} onCreate={create} onOpenMessage={openMessage} busy={false} work={work} filter={filter} onFilter={setFilter} onLoadEarlier={noop} privateWork={<section className="bank-relationship-private"><h4>Your draft work</h4><p>Editable examples. Download a plain file, then decide what to do next.</p><div className="client-work-demo-actions">{(['proposal','invoice','document','agreement'] as const).map(kind=><button type="button" key={kind} onClick={()=>create(kind)}><FileText size={15}/>{kind[0].toUpperCase()+kind.slice(1)}</button>)}</div><button type="button" className="bank-relationship-text-action" onClick={()=>setView('delivery')}>Read the example handover<ArrowUpRight size={15}/></button><button type="button" className="bank-relationship-text-action" onClick={()=>{record.continueConversation();setView('thread');}}>Continue the example relationship<ArrowUpRight size={15}/></button></section>}/></section><section hidden={tab!=='context'} aria-label="Relationship context"><RelationshipContextView example title={clientLabel} people={[{id:'owner',name:content.owner.name},{id:'client',name:clientLabel}]} query={query} onQuery={setQuery} sources={sources} onOpenMessage={openMessage} onLoadEarlier={noop}/><div className="client-work-demo-resources">{content.resources.map(resource=><a key={resource.href} href={resource.href}>{resource.label}<ArrowUpRight size={14}/></a>)}</div></section></div>
    </div>
    <div className="client-work-demo-panel" hidden={view!=='delivery'}><button type="button" className="bank-document-back" onClick={()=>{setView('workspace');setTab('work');}}><ArrowLeft size={15}/>Back to Work</button><span className="client-work-demo-eyebrow">Example handover</span><h3>{content.delivery.title}</h3><p>{content.delivery.body}</p><p>Inspect the work against your agreed scope before acknowledging a real delivery.</p><button type="button" className="secondary-button" onClick={()=>{record.continueConversation();setView('thread');}}>Continue the example conversation<ArrowUpRight size={15}/></button></div>
    {opened.map(row=>{const source=session.scenario(row.scenarioId),active=view==='composer'&&selected===row.scenarioId&&editor===row.kind;const example={onAddToConversation(){source.addDocument(row.kind);setView('thread');}};return <div key={row.scenarioId+':'+row.kind} className="client-work-demo-editor" hidden={!active}>{row.kind==='proposal'||row.kind==='invoice'?<ProposalComposer presentation="embedded" example={example} workspace={source.proposal(row.kind)} onClose={()=>setView('thread')} onSent={noop}/>:<DocumentComposer presentation="embedded" example={example} workspace={source.document(row.kind)} onClose={()=>setView('thread')}/>}</div>;})}
    {state.notice&&<p className="client-work-demo-notice" role="status">{state.notice}</p>}
   </div>
  </div>
  <div className="client-work-demo-footer"><p>Bring the same flow to your own client work.</p><a className="primary-button" href="/#account/messages">Open Messages<ArrowUpRight size={16}/></a></div>
 </section>;
}
