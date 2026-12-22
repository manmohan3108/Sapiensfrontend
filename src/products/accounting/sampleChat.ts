import { attention, canDraftRequest, documentRequest, format, nextAction, status, target, type FileCase, type Firm, type Message } from './sample';

// Only the sample firm uses these local intents. A request prepares drafts, never a delivery.
export function ask(firm: Firm, thread: number, month: string, question: string): Firm {
  const text = question.trim().toLowerCase();
  const named = firm.clients.filter(c => text.includes(c.name.toLowerCase()));
  const ids = named.map(c => c.id);
  const drafting = /^(draft|prepare|follow up|send reminders?|remind)\b/.test(text) && /remind|follow[ -]?up|request/.test(text);
  // General reads the same periods as its briefing. Drafts only affect the selected month.
  const acrossMonths = !thread && !drafting;
  const files = firm.cases.filter(f => (acrossMonths ? f.month <= month : f.month === month) &&
    (thread ? f.client === thread : !ids.length || ids.includes(f.client)));
  const name = (f: FileCase) => firm.clients.find(c => c.id === f.client)!.name;
  const open = files.filter(f => f.review !== 'Completed');
  const { today } = firm;
  const records: Message[] = [];
  let cases = firm.cases;
  function answer(body: string, rows: FileCase[] = [], panel?: ReturnType<typeof nextAction>['panel']) {
    const links = rows.map(f => ({ client: f.client, month: f.month, panel: panel ?? (thread ? nextAction(f, today).panel : undefined) }));
    records.push({ thread, month, day: today, question, text: body, links, requests: panel === 'Communication' });
    return { ...firm, cases, messages: [...(firm.messages || []), ...records] };
  }
  if (thread && ids.some(id => id !== thread)) return answer('This conversation covers one client. Ask in General for other clients.');
  if (!files.length) return answer('There is no file for this period. Try another month.');
  if (drafting) {
    if (!thread && !ids.length && !/\b(all|everyone|everybody)\b/.test(text)) {
      return answer('Name the client or say “Draft follow-ups for all”. I’ll leave them for review.');
    }
    const prepared: FileCase[] = [];
    const skipped: string[] = [];
    cases = cases.map(file => {
      if (!open.includes(file)) return file;
      const recipient = firm.clients.find(c => c.id === file.client)!;
      const { outstanding, suggestion, requestBasis } = documentRequest(file, recipient, today);
      if (!outstanding.length) return file;
      if (!canDraftRequest(file, today)) {
        skipped.push(recipient.name + (file.draft?.trim() ? ' already has a draft' : ' has a later follow-up'));
        return file;
      }
      prepared.push(file);
      if (!thread) records.push({ thread: file.client, day: today, month, activity: true, requests: true,
        text: 'General · I prepared a document request for ' + recipient.contact + '. Review it before sending.', links: [file.client] });
      return { ...file, draft: suggestion, requestBasis, requesting: true,
        history: ['Sapien prepared a document request', ...file.history] };
    });
    return answer((prepared.length ? 'I prepared ' + prepared.length + (prepared.length === 1 ? ' draft.' : ' drafts.') : 'No new drafts needed.') +
      ' Nothing was sent.' + (skipped.length ? '\n' + skipped.join('\n') : ''), prepared, 'Communication');
  }
  const task = question.trim().match(/^add task\s*[:\-]?\s+(.+)$/i);
  if (task) {
    const title = task[1].trim();
    if (!thread) return answer('Open the client conversation to add a task to their checklist.');
    const file = files[0];
    if (!['Open', 'Changes requested'].includes(file.review)) return answer('The checklist is locked for review or delivery.');
    if (file.work.some(job => job.title.toLowerCase() === title.toLowerCase())) return answer('That task already exists.');
    cases = cases.map(f => f === file ? { ...f, work: [...f.work, { title, done: false, custom: true, once: true }],
      history: ['Added from chat · ' + title, ...f.history] } : f);
    return answer('Added “' + title + '” to this month’s work.', [file], 'Checklist');
  }
  let rows = open;
  let panel: ReturnType<typeof nextAction>['panel'] | undefined;
  let describe = (f: FileCase) => nextAction(f, today).text;
  if (/overdue|late\b/.test(text)) {
    rows = open.filter(f => target(f) < today);
    describe = f => 'Due ' + format(target(f)) + ' · ' + nextAction(f, today).text;
  } else if (/missing|documents?|files?|statement/.test(text)) {
    panel = 'Documents';
    rows = open.filter(f => f.docs.some(d => d.state !== 'Verified'));
    describe = f => f.docs.filter(d => d.state !== 'Verified').map(d => d.name + ' · ' + (d.wrong ? 'Wrong period' : d.state)).join(', ');
  } else if (/approval|in review|for review/.test(text)) {
    panel = 'Checklist';
    rows = open.filter(f => f.review === 'In review');
  } else if (/attention/.test(text)) {
    rows = open.filter(f => attention(f, today));
  } else if (/deadline|due date/.test(text)) {
    describe = f => format(target(f)) + ' · ' + status(f);
  } else if (/pending|status|progress|next|summary|what.*work/.test(text) || ids.length) {
    if (thread || ids.length) rows = files;
  } else {
    return answer('In this demo, ask about pending work, missing files, deadlines or reviews. You can also draft follow-ups.' +
      (thread ? ' Type “Add task” followed by the task name to add it to Work.' : ''));
  }
  return answer(rows.length ? rows.map(f => (thread ? '' : name(f) + ' · ' + format(f.month) + ' — ') + describe(f)).join('\n\n')
    : 'No matching items ' + (acrossMonths ? 'through ' : 'for ') + format(month) + '.', rows, panel);
}
