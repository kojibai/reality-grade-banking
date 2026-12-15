const workText = (value: unknown, limit = 2400) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const workRows = (value: unknown) => Array.isArray(value) ? value.filter(isWorkRecord) : [];
const isWorkRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;

export const isActiveTwinWork = (status: unknown) => status === 'planning' || status === 'running';

export const twinWorkActions = ['review','continue','restart','send','archive'] as const;
export type TwinWorkAction = typeof twinWorkActions[number];
export function isTwinWorkAction(value:unknown):value is TwinWorkAction {
  return twinWorkActions.some(action=>action===value);
}
export type TwinWorkReview = ReturnType<typeof projectTwinWorkReview>;
export function projectTwinWorkReview(review:Record<string,unknown>) {
  return {
    contacts: workRows(review.contacts).slice(0,96).map(row=>({
      name:workText(row.fullName,200), company:workText(row.company,200), role:workText(row.role,200),
      email:workText(row.email,255), phone:workText(row.phone,100), reason:workText(row.reason ?? row.signal,500), status:workText(row.status,40),
    })),
    activity: workRows(review.activity).slice(0,8).map(row=>({summary:workText(row.summary,400),detail:workText(row.detail,800)})),
    nextAction:workText(review.nextAction), contactCount:count(review.contactCount), deliveredCount:count(review.deliveredCount),
  };
}

/** Bounded display of the existing owner task. Actual dispatch and records stay in Receiz. */
export function projectTwinWorkTask(task: Record<string, unknown>) {
  const imports = isWorkRecord(task.contactImport) ? task.contactImport : {};
  const created = count(imports.createdCount), updated = count(imports.updatedCount);
  return {
    updatedAt: workText(task.updatedAt, 40),
    id: workText(task.id, 200), title: workText(task.title, 240), summary: workText(task.summary),
    status: workText(task.status, 24), channel: workText(task.channel, 24), nextAction: workText(task.nextAction),
    stages: workRows(task.stages).slice(0, 16).map(stage => ({id: workText(stage.id, 160), label: workText(stage.label, 240), status: workText(stage.status, 24), detail: workText(stage.detail)})),
    updates: workRows(task.logs).slice(-8).map(log => ({id: workText(log.id, 160), message: workText(log.message), tone: workText(log.tone, 24)})),
    results: Array.isArray(task.previewLines) ? task.previewLines.slice(0, 12).map(line => workText(line)).filter(Boolean) : [],
    actions: Array.isArray(task.workActions) ? [...new Set(task.workActions.filter(isTwinWorkAction))] : [],
    contacts: created === undefined && updated === undefined ? undefined : {created, updated},
  };
}

export type TwinWorkTaskDisplay = ReturnType<typeof projectTwinWorkTask>;

export function projectTwinWorkCampaign(campaign: Record<string, unknown>): TwinWorkTaskDisplay | null {
  const id = workText(campaign.id, 160);
  if (!id || campaign.isArchived === true) return null;
  const metrics = isWorkRecord(campaign.metrics) ? campaign.metrics : {};
  const totals = [
    ['Contacts', count(metrics.contactCount)],
    ['Sent', count(metrics.deliveredCount)],
    ['Replies', count(metrics.repliedCount)],
    ['Appointments', count(metrics.bookedCount)],
  ] as const;
  const runs = workRows(campaign.recentRuns).slice(0, 8);
  const status = workText(campaign.status, 24);
  const latestRun = runs[0];
  const active = (status === 'researching' || status === 'running') && latestRun?.status === 'running';
  return {
    updatedAt: workText(campaign.updatedAt, 40),
    id: 'campaign:' + id, title: workText(campaign.title, 240), summary: workText(campaign.latestRunSummary),
    status: active ? 'running' : status === 'running' ? 'saved' : status,
    channel: workText(campaign.channel, 24), nextAction: workText(campaign.nextAction),
    stages: active ? [{id: workText(latestRun.id, 160), label: latestRun.kind === 'research' ? 'Researching contacts' : 'Campaign work', status: 'running', detail: ''}] : [],
    updates: runs.map(run => ({id: workText(run.id, 160), message: workText(run.summary), tone: run.status === 'failed' ? 'error' : run.status === 'blocked' ? 'warning' : 'info'})),
    results: totals.flatMap(([label,value]) => value ? [`${label}: ${value}`] : []),
    actions: [],
    contacts: undefined,
  };
}

// Only presentation survives a closed session. Never restore dispatch permissions or review data.
export function projectHeldTwinWork(value:unknown,ownerUid:string){
  if(!isWorkRecord(value)||value.ownerUid!==ownerUid||!Array.isArray(value.tasks)||!Array.isArray(value.campaigns)||
    value.tasks.length>128||value.campaigns.length>128||!value.tasks.every(isWorkRecord)||!value.campaigns.every(isWorkRecord))return;
  const tasks=value.tasks.map(row=>{
    const {actions:_,contacts,updates,results,...task}=projectTwinWorkTask(row);
    return {...task,logs:updates,previewLines:results,...(contacts?{contactImport:{createdCount:contacts.created,updatedCount:contacts.updated}}:{})};
  });
  const campaigns=value.campaigns.filter(row=>row.isArchived!==true).map(row=>{
    const metrics=isWorkRecord(row.metrics)?row.metrics:{};
    return {id:workText(row.id,200),title:workText(row.title,240),status:workText(row.status,48),objective:workText(row.objective),
      metrics:{contactCount:count(metrics.contactCount),bookedCount:count(metrics.bookedCount)},
      latestRunSummary:workText(row.latestRunSummary),nextAction:workText(row.nextAction)};
  });
  const a=value.attribution;
  const attribution=isWorkRecord(a)?{sourceLine:workText(a.sourceLine),metrics:workRows(a.metrics).slice(0,24).map(m=>({
    id:workText(m.id,160),label:workText(m.label,240),value:workText(m.value,240)
  }))}:undefined;
  return {ownerUid,tasks,campaigns,attribution};
}
