import assert from 'node:assert/strict';
import test from 'node:test';
import { groupWork } from '../src/products/accounting/workGroups.ts';

const stages = {
  Document: ['Missing', 'Received', 'Processed'],
  Task: ['Open', 'In review', 'Approved'],
  Compliance: ['Open', 'In review', 'Approved', 'Completed'],
  Record: ['Recorded'], Observation: ['Noted'], Communication: ['Logged'],
};

test('empty registers have three empty queues', () => {
  assert.deepEqual(groupWork([], stages), { needs: [], waiting: [], done: [] });
});

test('only the last stage closes work and one-step logs stay out of the queues', () => {
  const items = Object.entries(stages).flatMap(([kind, steps]) => steps.map(status => ({ kind, status })));
  const { needs, waiting, done } = groupWork(items, stages);
  const label = item => item.kind + '/' + item.status;
  assert.deepEqual(needs.map(label), [
    'Document/Received', 'Task/Open', 'Task/In review',
    'Compliance/Open', 'Compliance/In review', 'Compliance/Approved',
  ]);
  assert.deepEqual(waiting.map(label), ['Document/Missing']);
  assert.deepEqual(done.map(label), ['Document/Processed', 'Task/Approved', 'Compliance/Completed']);
});

test('a reopened request moves back to waiting and retains the supplied priority order', () => {
  const first = { id: 8, kind: 'Document', status: 'Processed' };
  const second = { id: 2, kind: 'Document', status: 'Missing' };
  const items = [first, second];
  assert.deepEqual(groupWork(items, stages).waiting, [second]);
  first.status = 'Missing';
  assert.deepEqual(groupWork(items, stages), { needs: [], waiting: [first, second], done: [] });
});
