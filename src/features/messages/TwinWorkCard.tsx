import {Activity, Check, ChevronDown, Circle, Mail, TriangleAlert} from 'lucide-react';
import {useState} from 'react';
import {isActiveTwinWork, type TwinWorkTaskDisplay} from '../../receiz/twin-work-display';
import './twin-work-card.css';

const statuses: Readonly<Record<string, string>> = {
  planning: 'Planning', running: 'In progress', completed: 'Complete', pending: 'Pending', blocked: 'Needs attention', failed: 'Couldn’t finish',
  researching: 'Research saved', saved: 'Latest saved progress', draft: 'Draft', ready: 'Ready', waiting: 'Waiting',
};
const channels: Readonly<Record<string, string>> = {email: 'Email', sms: 'Text message', 'app-webhook': 'Connected app'};
const statusLabel = (status: string) => statuses[status] ?? 'Awaiting an update';

export function TwinWorkCard({task, summary, unavailable = false, initiallyOpen = isActiveTwinWork(task.status)}: {
  task: TwinWorkTaskDisplay; summary?: string; unavailable?: boolean; initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const working = isActiveTwinWork(task.status) && !unavailable;
  const completed = task.stages.filter(stage => stage.status === 'completed').length;
  const current = task.stages.find(stage => stage.status === 'running');
  const channel = channels[task.channel];
  const status = unavailable ? 'Progress unavailable' : statusLabel(task.status);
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
      {(summary || task.summary) && <p className="bank-twin-work-summary">{summary || task.summary}</p>}
      {unavailable && <p role="status">The latest update is unavailable. Showing the last update received for this task.</p>}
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
      {task.updates.length > 0 && <details className="bank-twin-work-log">
        <summary>Recent activity <ChevronDown size={14} aria-hidden="true"/></summary>
        <ul>{task.updates.map((update, index) => <li key={update.id || index} data-tone={update.tone}>{update.message}</li>)}</ul>
      </details>}
    </div>}
  </details>;
}
