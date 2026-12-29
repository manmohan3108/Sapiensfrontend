import assert from 'node:assert/strict';
import test from 'node:test';
import { ChatDraftStore, nextQueuedMessage, queueScopeFor } from '../src/app/core/state/chatDraftStore.ts';
import { pendingTurn } from '../src/app/core/services/chatMessages.ts';

const scope = queueScopeFor('1', 'thread', 'client', '2026-11');
const first = { id: 'a', state: 'queued', text: 'First', attachments: [{ id: 'doc', name: 'data.csv' }], quote: { id: 'reply' } };
const second = { id: 'b', state: 'queued', text: 'Second', attachments: [] };

test('only release the first queued message after pending work finishes', () => {
  for (const status of ['queued', 'processing', 'replying', 'waiting']) {
    assert.equal(nextQueuedMessage([first, second], pendingTurn(status)), undefined);
  }
  assert.equal(nextQueuedMessage([first, second], pendingTurn('completed')), first);
  assert.equal(nextQueuedMessage([], false), undefined);
});

test('editing pauses the head and preserves its attachments, reply and place', () => {
  const store = new ChatDraftStore();
  store.enqueue(scope, first);
  store.enqueue(scope, second);
  const ref = { scope, id: first.id };
  store.updateQueued(ref, { edit: '' });
  assert.equal(nextQueuedMessage(store.getQueues()[scope], false), undefined);
  store.updateQueued(ref, { text: 'Revised', edit: undefined });
  assert.deepEqual(nextQueuedMessage(store.getQueues()[scope], false), { ...first, text: 'Revised', edit: undefined });
  for (const state of ['sending', 'held']) {
    store.updateQueued(ref, { state });
    assert.equal(nextQueuedMessage(store.getQueues()[scope], false), undefined);
  }
});

test('Send now can release a later message without losing the first or an unrelated draft', () => {
  const store = new ChatDraftStore();
  store.enqueue(scope, first);
  store.enqueue(scope, second);
  const submission = { queued: { scope, id: second.id }, text: second.text, sessionId: 'thread',
    sapienId: '1', attachmentIds: [], workspaceScope: 'client', workMonth: '2026-11' };
  const key = 'conversation:1:workspace:client:2026-11:draft';
  const views = new Map([[key, second.text]]);
  store.pendingSubmissions.set('request', submission);
  store.confirmSubmission('request', submission, views);
  store.confirmSubmission('request', submission, views);
  assert.equal(views.get(key), second.text);
  assert.deepEqual(store.getQueues()[scope], [first]);
  assert.equal(store.hasUnsentWork(), true);
  store.updateQueued({ scope, id: first.id }, null);
  assert.equal(store.hasUnsentWork(), false);
});

test('queues stay separate across accounts, Sapiens, threads, clients and months', () => {
  const store = new ChatDraftStore();
  store.enqueue(scope, first);
  for (const other of [
    queueScopeFor('2', 'thread', 'client', '2026-11'), queueScopeFor('1', 'other', 'client', '2026-11'),
    queueScopeFor('1', 'thread', 'other', '2026-11'), queueScopeFor('1', 'thread', 'client', '2026-12'),
  ]) assert.equal(store.getQueues()[other], undefined);
  assert.equal(new ChatDraftStore().getQueues()[scope], undefined);
});
