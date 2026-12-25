import type { Item, Register } from './register';

export function groupWork(items: Item[], stages: Register['stages']) {
  const needs: Item[] = [];
  const waiting: Item[] = [];
  const done: Item[] = [];

  for (const item of items) {
    const steps = stages[item.kind];
    // One-step notes, records and communication logs aren't completed tasks.
    if (steps.length < 2) continue;
    if (item.status === steps[steps.length - 1]) done.push(item);
    else if (item.kind === 'Document' && item.status === 'Missing') waiting.push(item);
    else needs.push(item);
  }
  return { needs, waiting, done };
}
