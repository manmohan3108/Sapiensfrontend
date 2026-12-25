import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseUpdates, updateReplyDraft, updatesPath } from '../src/products/accounting/updates.ts';

const general = { firm: '36', month: '' };
const scope = { ...general, clientId: 17, month: '2026-11' };
const design = readFileSync(new URL('../src/products/accounting/ACCOUNTING_AND_CA_TECHNICAL_DESIGN.md', import.meta.url), 'utf8');
const sample = JSON.parse(design.split('#### Accounting updates')[1].split('```json')[1].split('```')[0]);
const [row] = sample.updates;
const empty = { sapien_id: 36, client_id: null, work_month: null, updates: [], next_cursor: null };

test('General omits filters, client pagination preserves filters and encodes cursors', () => {
  const base = '/sapien/36/accounting/updates';
  assert.equal(updatesPath(general), base);
  assert.equal(updatesPath({ ...general, clientId: 17 }), base + '?client_id=17');
  assert.equal(updatesPath(scope, 'a+/='), base + '?client_id=17&work_month=2026-11&cursor=a%2B%2F%3D');
});

test('documented client response and empty General response are valid', () => {
  assert.deepEqual(parseUpdates(sample, scope).updates, [row]);
  assert.deepEqual(parseUpdates(empty, general), { updates: [], next_cursor: null });
});

test('General accepts client and firm updates together', () => {
  const firm = { ...row, id: 'firm', client_id: null, work_month: null, actions: [], evidence_item_ids: [] };
  const page = { ...empty, updates: [firm, row], next_cursor: 'more' };
  assert.deepEqual(parseUpdates(page, general), { updates: [firm, row], next_cursor: 'more' });
});

test('reject wrong scope, missing data, malformed records and unsupported actions', () => {
  for (const bad of [{ sapien_id: 40 }, { client_id: 8 }, { work_month: null }, { updates: null },
    { next_cursor: '' }, { updates: Array(21).fill(row) }]) {
    assert.throws(() => parseUpdates({ ...sample, ...bad }, scope));
  }
  for (const bad of [{ client_id: 18 }, { work_month: '2026-10' }, { description: '' },
    { actions: ['send'] }, { type: 'constructor' }, { status: 'unknown' }, { occurred_at: '2026-12-01' },
    { evidence_item_ids: [-1] }]) {
    assert.throws(() => parseUpdates({ ...sample, updates: [{ ...row, ...bad }] }, scope));
  }
});

test('sample feeds keep examples isolated from real evidence and actions', async () => {
  const { sampleUpdates } = await import('../src/products/accounting/sampleUpdates.ts');
  const firm = sampleUpdates(undefined, '');
  assert.equal(new Set(firm.updates.map(row => row.client_id)).size, 3);
  assert.ok(firm.updates.every(row => firm.names.has(row.client_id)));
  const client = sampleUpdates(17, '2026-03');
  assert.ok(client.updates.every(row => row.client_id === 17 && row.work_month === '2026-03'));
  for (const feed of [firm, client]) {
    assert.equal(new Set(feed.updates.map(row => row.type)).size, 5);
    for (const row of feed.updates) {
      assert.ok(feed.evidence.get(row.id).evidence);
      assert.deepEqual(row.evidence_item_ids, []);
      assert.deepEqual(row.actions, []);
    }
  }
});

test('reply draft quotes each line and identifies the client, update and work period', () => {
  const decision = { ...row, type: 'decision', description: 'Invoice W-101 appears twice.\nKeep one draft?' };
  assert.equal(updateReplyDraft(decision, 'ABC Electricals'),
    'ABC Electricals · 2026-11 · Decision needed · Update u-102\n> Invoice W-101 appears twice.\n> Keep one draft?\n\nMy reply: ');
  assert.ok(updateReplyDraft({ ...decision, client_id: null, work_month: null }, 'Firm')
    .startsWith('Firm · Decision needed · Update u-102'));
});
