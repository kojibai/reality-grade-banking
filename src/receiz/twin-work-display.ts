const workText = (value: unknown, limit = 2400) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const workRows = (value: unknown) => Array.isArray(value) ? value.filter(isWorkRecord) : [];
const isWorkRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

export const isActiveTwinWork = (status: unknown) => status === 'planning' || status === 'running';

/** Bounded display of the existing owner task. Actual dispatch and records stay in Receiz. */
export function projectTwinWorkTask(task: Record<string, unknown>) {
  const imports = isWorkRecord(task.contactImport) ? task.contactImport : {};
  const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  const created = count(imports.createdCount), updated = count(imports.updatedCount);
  return {
    id: workText(task.id, 200), title: workText(task.title, 240), summary: workText(task.summary),
    status: workText(task.status, 24), channel: workText(task.channel, 24), nextAction: workText(task.nextAction),
    stages: workRows(task.stages).slice(0, 16).map(stage => ({id: workText(stage.id, 160), label: workText(stage.label, 240), status: workText(stage.status, 24), detail: workText(stage.detail)})),
    updates: workRows(task.logs).slice(-8).map(log => ({id: workText(log.id, 160), message: workText(log.message), tone: workText(log.tone, 24)})),
    results: Array.isArray(task.previewLines) ? task.previewLines.slice(0, 12).map(line => workText(line)).filter(Boolean) : [],
    contacts: created === undefined && updated === undefined ? undefined : {created, updated},
  };
}

export type TwinWorkTaskDisplay = ReturnType<typeof projectTwinWorkTask>;
