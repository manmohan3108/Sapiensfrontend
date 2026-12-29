import assert from 'node:assert/strict';
import test from 'node:test';
import { pastedFiles } from '../src/app/components/workspace/chatClipboard.ts';

const csv = new File(['amount\n20'], 'ledger.csv', { type: 'text/csv' });
const pdf = new File(['sample'], 'invoice.pdf', { type: 'application/pdf' });
const image = new File(['preview'], 'image.png', { type: 'image/png' });
const clipboard = (files, text = '', items = files) => ({
  files, getData: () => text,
  items: items.map(file => ({ kind: 'file', getAsFile: () => file })),
});

test('files take precedence over filenames without duplicating clipboard items', () => {
  assert.deepEqual(pastedFiles(clipboard([csv, pdf], 'ledger.csv\ninvoice.pdf')), [csv, pdf]);
});

test('item-only clipboard exposes files and skips unreadable entries', () => {
  assert.deepEqual(pastedFiles(clipboard([], 'ledger.csv', [null, csv])), [csv]);
});

test('plain text and filenames alone stay text', () => {
  for (const text of ['ledger.csv', 'hello']) assert.deepEqual(pastedFiles(clipboard([], text)), []);
});

test('spreadsheet text survives a preview image while standalone images reach file validation', () => {
  assert.deepEqual(pastedFiles(clipboard([image], 'amount\t20')), []);
  assert.deepEqual(pastedFiles(clipboard([image])), [image]);
});
