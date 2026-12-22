export const sections = ['Today', 'Clients', 'Work', 'Documents', 'Communication'] as const;
export type Section = typeof sections[number];
export type Stage = 'Missing' | 'Requested' | 'Received' | 'Verified';
export type Version = { file: string; period: string; summary: string; reason: string };
export type Evidence = { versions?: Version[]; period?: string; custom?: boolean; name: string; state: Stage; file?: string; wrong?: boolean; summary?: string };
export type Note = { from: string; text: string };
export type Assignment = { owner?: string; due?: string; targetDay?: string; after?: string; custom?: boolean; once?: boolean; title: string; done: boolean };
export type Client = {
  id: number; name: string; contact: string; email: string; service: string; owner: string;
};
export type FileCase = {
  profile: Client; requestBasis?: string; returnedOutput?: string;
  client: number; month: string; due: string; targetDay?: string; docs: Evidence[]; work: Assignment[];
  review: 'Open' | 'In review' | 'Changes requested' | 'Approved' | 'Completed';
  service?: string; owner?: string; draft?: string; requesting?: boolean;
  reminder?: string; promise?: string; reviewer?: string; output?: string;
  notes: Note[]; history: string[];
};
export type Firm = { clients: Client[]; cases: FileCase[]; today: string };

export function format(value: string) {
  const month = value.length === 7;
  return new Date(value + (month ? '-01' : '') + 'T12:00:00').toLocaleDateString('en-IN',
    month ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
}
export function next(month: string) {
  const date = new Date(month + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 7);
}

export function monthly(client: Client, month: string, day = '10'): FileCase {
  const books = client.service.includes('Bookkeeping');
  const gst = client.service.includes('GST');
  const names = ['Sales register', 'Purchase register', ...(books ? ['Bank statement'] : [])];
  const jobs = [...(books ? ['Post sales and purchases', 'Reconcile bank statement'] : []),
    ...(gst ? ['Compare purchases with GSTR-2B', 'Prepare GST workings'] : []), 'Prepare client summary'];
  return {
    client: client.id, profile: { ...client }, service: client.service, owner: client.owner, month, due: next(month) + '-' + day, review: 'Open',
    docs: names.map(name => ({ name, state: 'Missing' })),
    work: jobs.map((title, i) => ({ title, done: false, after: jobs[i - 1] })),
    history: ['Monthly checklist created for ' + format(month)], notes: [],
  };
}

export function receive(doc: Evidence, month: string, client: number): Evidence {
  const variation = (client - 1) * 7 + Number(month.slice(-2)) - 11;
  const money = (amount: number) => '₹' + amount.toLocaleString('en-IN');
  const bank = doc.name.includes('Bank');
  return { ...doc, period: month, wrong: false, state: 'Received',
    file: doc.name.replaceAll(' ', '_') + '_' + month + (bank ? '.pdf' : '.xlsx'),
    summary: bank ? 'HDFC ••' + (4811 + client) + ' · ' + (83 + variation) + ' transactions · Closing balance ' + money(483200 + variation * 2370)
      : doc.name === 'Sales register' ? (150 + variation) + ' invoices · Net sales ' + money(1500000 + variation * 6400)
      : doc.name === 'Purchase register' ? (80 + variation) + ' bills · Purchases ' + money(960000 + variation * 4130) : 'Sample supplied by the client' };
}

export function status(file: FileCase) {
  if (file.review !== 'Open') return file.review;
  if (file.docs.some(doc => doc.wrong)) return 'Wrong period';
  if (file.docs.some(doc => doc.state === 'Missing')) return 'Missing documents';
  if (file.docs.some(doc => doc.state === 'Requested')) return 'Awaiting client';
  if (file.docs.some(doc => doc.state === 'Received')) return 'Verify documents';
  return file.work.every(job => job.done) ? 'Ready for review' : 'In progress';
}

export function sampleFirm(): Firm {
  const clients = [
    ['ABC Electricals', 'Rajesh', 'Bookkeeping + GST', 'Priya'],
    ['Kalinga Furnishings', 'Anita', 'GST', 'Arjun'],
    ['Blue Bay Foods', 'Meera', 'Bookkeeping', 'Priya'],
    ['Patnaik Hardware', 'Sanjay', 'Bookkeeping + GST', 'Arjun'],
    ['Disha Design Studio', 'Neha', 'Bookkeeping', 'Priya'],
    ['Odisha Packaging', 'Amit', 'GST', 'Arjun'],
    ['Konark Auto Parts', 'Ravi', 'Bookkeeping + GST', 'Priya'],
    ['Lotus Textiles', 'Uma', 'GST', 'Arjun'],
  ].map(([name, contact, service, owner], id) => ({
    id: id + 1, name, contact, service, owner, email: contact.toLowerCase() + '@example.com',
  }));
  const cases = clients.map((client, i) => {
    const file = monthly(client, '2026-11', ['08','06','07','09','10','11','14','07'][i]);
    file.docs = file.docs.map((doc, j) => {
      if (i === 4 || (i === 1 && j === 1)) return doc;
      if (i === 0 && j === 2) return { ...receive(doc, '2026-10', client.id), wrong: true };
      if (i === 6 && j === 2) return { ...doc, state: 'Requested' };
      return { ...receive(doc, file.month, client.id), state: i === 5 ? 'Received' : 'Verified' };
    });
    if (i === 0) {
      file.notes = [{ from: 'Priya', text: 'Please share the November HDFC statement for account ending 4812.' },
        { from: 'Rajesh', text: 'Attached the bank statement. Please check.' }];
      file.history.unshift('October statement received for November. Correction needed.');
    }
    if (i === 6) {
      file.promise = '2026-12-08';
      file.reminder = '2026-12-09';
    }
    if (i === 6) file.notes.push({ from: client.owner, text: 'Please send the November bank statement.' });
    if (i === 6) file.notes.push({ from: client.contact, text: 'I will send the statement on 8 December.' });
    if ([2,3,7].includes(i)) {
      file.work.forEach((job, index) => { job.done = i !== 3 || index === 0; });
      if (i !== 3) {
        file.review = i === 2 ? 'In review' : 'Completed';
        file.output = i === 2 ? 'Bank activity reconciled. No open differences in the sample books.' : 'GST working reviewed and shared with client.';
        if (i === 7) file.reviewer = 'K. Sharma';
        file.history.unshift(i === 2 ? 'Priya submitted the books for review' : 'Partner approved and closed the work');
      }
    }
    return file;
  });
  return { today: '2026-12-07', clients, cases };
}

export function previousVersion(doc: Evidence, reason: string): Evidence {
  const versions = [...(doc.versions || [])];
  if (doc.file) versions.push({ file: doc.file, period: doc.period || (doc.wrong ? '2026-10' : ''),
    summary: doc.summary || '', reason });
  return { name: doc.name, state: 'Missing', custom: doc.custom, versions };
}

export function prerequisite(job: Assignment, work: Assignment[]) {
  return job.after && !work.some(w => w.title === job.after && w.done) ? job.after : '';
}

// Dependencies can only point backwards, so a single pass reopens all affected work.
export function enforceOrder(work: Assignment[]) {
  const result: Assignment[] = [];
  for (const job of work) result.push(prerequisite(job, result) ? { ...job, done: false } : job);
  return result;
}

export function monthEnd(period: string) {
  const end = new Date(next(period) + '-01T00:00:00Z');
  end.setUTCDate(0);
  return end.toISOString().slice(0, 10);
}

function shiftDate(date: string, from: string, to: string, day: string) {
  const period = date.slice(0, 7) === from ? to : next(to);
  const target = period + '-' + day;
  const end = monthEnd(period);
  return target > end ? end : target;
}

export function rollForward(client: Client, period: string, prior?: FileCase) {
  const file = monthly(client, period);
  if (!prior) return file;
  file.targetDay = prior.targetDay || prior.due.slice(-2);
  file.due = shiftDate(prior.due, prior.month, period, file.targetDay);
  for (const doc of prior.docs) {
    if (doc.custom && !file.docs.some(d => d.name === doc.name)) file.docs.push({ name: doc.name, state: 'Missing', custom: true });
  }
  const jobs = [...file.work, ...prior.work.filter(j => j.custom && !j.once && !file.work.some(w => w.title === j.title))];
  file.work = jobs.map((job, index) => {
    const old = prior.work.find(j => j.title === job.title && !j.once);
    if (!old) return job;
    const targetDay = old.targetDay || old.due?.slice(-2);
    const due = old.due && targetDay ? shiftDate(old.due, prior.month, period, targetDay) : undefined;
    return { ...old, done: false, targetDay, due: due && due > file.due ? file.due : due,
      after: jobs.slice(0, index).some(w => w.title === old.after) ? old.after : job.custom ? undefined : job.after };
  });
  return file;
}

export function followUp(file: FileCase) {
  if (!file.docs.some(doc => doc.state === 'Requested')) return '';
  return [file.reminder, file.promise].filter((date): date is string => !!date).sort().pop() || '';
}

export function nextTask(file: FileCase) {
  return file.work.filter(job => !job.done && !prerequisite(job, file.work))
    .sort((a, b) => (a.due || file.due).localeCompare(b.due || file.due))[0];
}

export function nextAction(file: FileCase, today: string) {
  const date = followUp(file);
  const wrong = file.docs.find(d => d.wrong);
  const priority = file.due < today || file.work.some(w => !w.done && w.due && w.due < today) ? 20 : 0;
  const action = (score: number, text: string, panel: 'Checklist' | 'Documents' | 'Communication') =>
    ({ score: score + priority, text, panel });
  if (file.review === 'In review') return action(60, 'Check the work summary and evidence before signing off.', 'Checklist');
  if (file.review === 'Approved') return action(55, 'Confirm delivery of the approved work.', 'Checklist');
  if (wrong) return action(100, wrong.name + ' covers ' + format(wrong.period || '2026-10') + '. Request ' + format(file.month) + ' instead.', 'Documents');
  if (date && date <= today) return action(90, 'Follow-up due ' + format(date) + '. Review the conversation and draft a reminder.', 'Communication');
  const missing = file.docs.filter(d => d.state === 'Missing');
  if (missing.length) return action(45, 'Request ' + missing.map(d => d.name).join(', ') + '.', 'Documents');
  if (file.docs.some(d => d.state === 'Received')) return action(65, 'Inspect and verify the received files.', 'Documents');
  if (file.docs.some(d => d.state === 'Requested')) return action(0, date ? 'Next follow-up on ' + format(date) : 'Set a follow-up date.', 'Communication');
  const task = nextTask(file);
  if (!task && file.work.some(job => !job.done)) return action(65, 'Resolve blocked task dependencies.', 'Checklist');
  return action(task && (task.due || file.due) < today ? 75 : 50, task ? 'Next task · ' + task.title : 'Submit the completed work for review.', 'Checklist');
}
