import type { AccountingUpdate } from './updates';

const names = ['ABC Electricals', 'Sunrise Foods', 'Metro Traders'];

type Example = Pick<AccountingUpdate, 'type' | 'status' | 'description'> & {
  time: string;
  source: string;
  evidence: string;
};

const examples: Example[] = [
  {
    type: 'decision', status: 'open', time: '10:15',
    description: 'Invoice W-101 appears twice. Should I keep just one draft for ₹18,400?',
    source: 'Compare invoice copies',
    evidence: 'Purchase register, row 28 and supplier PDF, page 1 both show Westline Supplies, invoice W-101 and ₹18,400. Neither draft has been posted.',
  },
  {
    type: 'commitment', status: 'waiting', time: '09:50',
    description: 'The client promised the bank statement by 4 pm. I’ll check for it before drafting a reminder.',
    source: 'View client message',
    evidence: 'Client message at 9:42 am · “I’ll send the statement for the account ending 4812 by 4 pm today.”',
  },
  {
    type: 'issue', status: 'open', time: '09:20',
    description: 'The sales register skips invoices S-118 to S-120. I need confirmation before closing the gap.',
    source: 'Check register rows',
    evidence: 'Sales register · Row 46 ends with S-117. Row 47 starts with S-121. The file has no cancellation notes.',
  },
  {
    type: 'completion', status: 'completed', time: '08:55',
    description: 'I matched 24 purchase invoices to the supplier register. Two others still need review.',
    source: 'View matching summary',
    evidence: '26 invoices checked · 24 matched by supplier, invoice number and amount. Two had different totals. No entries were posted.',
  },
  {
    type: 'suggestion', status: 'open', time: '08:30',
    description: 'I suggest sending one combined request for the missing receipts instead of separate reminders.',
    source: 'Read sample draft',
    evidence: '“Could you share the courier and travel receipts together when convenient?” This draft has not been sent.',
  },
];

// General uses fictional companies. Individual previews use only the selected conversation scope.
export function sampleUpdates(clientId: number | undefined, month: string) {
  const period = month || '2026-11';
  const updates = examples.map(({ time, type, status, description }, index): AccountingUpdate => ({
    id: 'sample-' + index,
    client_id: clientId ?? (index % names.length + 1),
    work_month: period, type, status, description,
    occurred_at: period + '-24T' + time + ':00+05:30',
    evidence_item_ids: [], actions: [],
  }));
  return {
    names: new Map(names.map((name, index) => [index + 1, name])),
    updates,
    evidence: new Map(updates.map((row, index) => [row.id, examples[index]])),
  };
}
