import {Activity, Check, ChevronDown, Circle, Mail, TriangleAlert} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {isActiveTwinWork,projectTwinWorkTask,type TwinWorkAction,type TwinWorkReview,type TwinWorkTaskDisplay} from '../../receiz/twin-work-display';
import type {TwinWorkspace} from '../../receiz/twin-workspace';
import './twin-work-card.css';

const statuses: Readonly<Record<string, string>> = {
  planning: 'Planning', running: 'In progress', completed: 'Complete', pending: 'Pending', blocked: 'Needs attention', failed: 'Couldn’t finish',
  researching: 'Research saved', saved: 'Latest saved progress', draft: 'Draft', ready: 'Ready', waiting: 'Waiting',
};
const channels: Readonly<Record<string, string>> = {email: 'Email', sms: 'Text message', 'app-webhook': 'Connected app'};
const statusLabel = (status: string) => statuses[status] ?? 'Awaiting an update';

const actionLabels: Record<TwinWorkAction,string> = {
  review: 'Review work', continue: 'Continue work', restart: 'Restart research', send: 'Send staged outreach', archive: 'Archive work',
};

export function TwinWorkCard({task:original, summary, unavailable = false, initiallyOpen = isActiveTwinWork(original.status), openWorkClient, onContact, review:originalReview}: {
  task: TwinWorkTaskDisplay; summary?: string; unavailable?: boolean; initiallyOpen?: boolean;
  openWorkClient?: () => Promise<TwinWorkspace>; onContact?:(email:string,name:string)=>void; review?:TwinWorkReview;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [updated, setUpdated] = useState<TwinWorkTaskDisplay>();
  const [review, setReview] = useState(originalReview);
  const [archived, setArchived] = useState(false);
  const [pending, setPending] = useState<TwinWorkAction>();
  const [error, setError] = useState('');
  const [watchClient,setWatchClient] = useState<TwinWorkspace>();
  const inFlight = useRef(false);
  const resumedAt = useRef('');
  const task = updated ?? original;

  useEffect(()=>{
    if(!watchClient)return;
    return watchClient.watchWork(value=>{
      const row=value.tasks.find(row=>row.id===original.id);
      if(!row || typeof row.updatedAt==='string' && Date.parse(row.updatedAt)<Date.parse(resumedAt.current))return;
      setUpdated(projectTwinWorkTask(row));
      if(!isActiveTwinWork(row.status))setWatchClient(undefined);
    },()=>setError('Could not refresh the work. Open Review work to check the saved result.'),{watchForTask:true});
  },[watchClient,original.id]);

  async function act(action:TwinWorkAction){
    if(!openWorkClient||inFlight.current)return;
    inFlight.current=true;setPending(action);setError('');
    try{
      const client=await openWorkClient();
      const result=await client.manageWork(task.id,action);
      setUpdated(result.task);
      if(result.review)setReview(result.review);
      if(result.archived)setArchived(true);
      if(action!=='review'&&isActiveTwinWork(result.task.status)){
        resumedAt.current=result.task.updatedAt;
        setReview(undefined);setWatchClient(client);
      }
    }catch(cause){
      const code=cause instanceof Error?cause.message:'';
      setError(code==='world_concierge_task_active'?'This work changed or a pass is already running. Review the current result.'
        :code==='world_concierge_work_action_unavailable'?'That action is unavailable in the current state. Review the saved work.'
        :code==='world_automation_required'?'This recovery needs your existing automation access.'
        :action==='review'?'Could not open this saved work. Try Review work again.':'The action could not be confirmed. Review the saved work before retrying.');
    }finally{inFlight.current=false;setPending(undefined);}
  }
  if(archived)return <p className="bank-twin-work-archive" role="status">Archived. Saved contacts and campaign history are kept.</p>;
  const progressUnavailable = unavailable && !updated;
  const working = isActiveTwinWork(task.status) && !progressUnavailable;
  const actions = openWorkClient && /^[0-9a-f-]{36}$/i.test(task.id)
    ? (task.actions?.length ? task.actions : ['review'] as const)
    : [];
  const currentReview = review ?? originalReview;
  const completed = task.stages.filter(stage => stage.status === 'completed').length;
  const current = task.stages.find(stage => stage.status === 'running');
  const channel = channels[task.channel];
  const status = progressUnavailable ? 'Waiting for an update' : statusLabel(task.status);
  return <details className="bank-twin-work-card" data-working={working} data-task-status={task.status}
    open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>
      <span className="bank-twin-work-signal" aria-hidden="true">
        {working ? <Activity size={18}/> : task.status === 'completed' ? <Check size={18}/> : <TriangleAlert size={17}/>}
      </span>
      <span className="bank-twin-work-title">
        <strong>{task.title || 'Twin task'}</strong>
        <small aria-live="polite">{status}{working && current?.label ? ` · ${current.label}` : ''}</small>
      </span>
      <ChevronDown size={16} className="bank-twin-work-chevron" aria-hidden="true"/>
    </summary>
    {open && <div className="bank-twin-work-body">
      {(task.summary || summary) && <p className="bank-twin-work-summary">{updated ? task.summary : summary || task.summary}</p>}
      {progressUnavailable && <p role="status">Showing the last update received for this task.</p>}
      {channel && <p className="bank-twin-work-channel">{task.channel === 'email' && <Mail size={13} aria-hidden="true"/>}{channel}</p>}
      {!!task.stages.length && <section aria-label="Work timeline">
        <div className="bank-twin-work-meter" aria-label={`${completed} of ${task.stages.length} steps complete`} role="img">
          {task.stages.map((stage, index) => <span key={stage.id || index} data-status={stage.status}/>)}
        </div>
        <ol className="bank-twin-work-stages">{task.stages.map((stage, index) => <li key={stage.id || index} data-status={stage.status}>
          <span className="bank-twin-work-step" aria-hidden="true">{stage.status === 'completed' ? <Check size={13}/> : stage.status === 'running' ? <Activity size={13}/> : <Circle size={10}/>}</span>
          <div><strong>{stage.label}</strong>{stage.detail && <p>{stage.detail}</p>}</div>
          <small>{statusLabel(stage.status)}</small>
        </li>)}</ol>
      </section>}
      {(task.results.length > 0 || task.contacts) && <section className="bank-twin-work-results" aria-label={working ? 'Results so far' : 'Results'}>
        <strong>{working ? 'Results so far' : 'Results'}</strong>
        {task.contacts && <dl>
          {task.contacts.created !== undefined && <div><dt>New contacts</dt><dd>{task.contacts.created}</dd></div>}
          {task.contacts.updated !== undefined && <div><dt>Updated contacts</dt><dd>{task.contacts.updated}</dd></div>}
        </dl>}
        {task.results.length > 0 && <ul>{task.results.map((line, index) => <li key={index}>{line}</li>)}</ul>}
      </section>}
      {task.nextAction && <p className="bank-twin-work-next"><strong>Next step</strong>{task.nextAction}</p>}
      {currentReview && <section className="bank-twin-work-results" aria-label="Saved campaign result">
        <strong>Saved campaign result</strong>
        {currentReview.contactCount !== undefined && <p>{currentReview.contactCount} staged contacts · {currentReview.deliveredCount ?? 0} contacted</p>}
        {currentReview.contacts.length > 0 && <ul>{currentReview.contacts.map((person,index)=>
          <li key={index}>{person.email && onContact
            ? <button className="bank-twin-work-contact" type="button" onClick={()=>onContact(person.email,person.name||person.company||person.email)}>{person.name || person.company || person.email}</button>
            : <strong>{person.name || person.company || person.email || person.phone}</strong>}
            <p>{[person.role,person.company,person.email,person.phone,person.status].filter(Boolean).join(' · ')}</p>
            {person.reason&&<p>{person.reason}</p>}
          </li>)}</ul>}
        {currentReview.activity.length > 0 && <details className="bank-twin-work-log"><summary>Saved activity</summary>
          <ul>{currentReview.activity.map((event,index)=><li key={index}><strong>{event.summary}</strong>{event.detail&&<p>{event.detail}</p>}</li>)}</ul>
        </details>}
        {currentReview.nextAction&&<p>{currentReview.nextAction}</p>}
      </section>}
      {actions.length > 0 && <div className="bank-twin-work-actions">
        {actions.filter(action=>action!=='send'||currentReview).map(action=><button key={action} type="button"
          disabled={!!pending} onClick={()=>void act(action)}>{pending===action?'Working…':actionLabels[action]}</button>)}
      </div>}
      {error&&<p role="alert">{error}</p>}
      {task.updates.length > 0 && <details className="bank-twin-work-log">
        <summary>Recent activity <ChevronDown size={14} aria-hidden="true"/></summary>
        <ul>{task.updates.map((update, index) => <li key={update.id || index} data-tone={update.tone}>{update.message}</li>)}</ul>
      </details>}
    </div>}
  </details>;
}
