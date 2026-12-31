import type { Item, Register } from './register';

export function isLinkedReceipt(item: Item) {
  return item.kind === 'Document' && item.status === 'Received' && !!item.receipts?.length;
}

export function needsReview(item: Item) {
  const latest = item.submissions?.[0];
  return item.status === 'In review' || !!item.document_review_open ||
    (item.status === 'Open' && !!latest?.feedback && !latest.revision_pending);
}

export function isOpenWork(item: Item, stages: Register['stages']) {
  const steps = stages[item.kind];
  return needsReview(item) || (item.status !== 'Cancelled' && !isLinkedReceipt(item) && item.status !== steps[steps.length - 1]);
}

export function groupWork(items: Item[]) {
  const needs: Item[] = [];
  const waiting: Item[] = [];
  const done: Item[] = [];

  for (const item of items) {
    if (needsReview(item)) needs.push(item);
    else if (item.kind === 'Document' && item.status === 'Missing') waiting.push(item);
    else if (item.status === 'Completed') done.push(item);
  }
  return { needs, waiting, done };
}
