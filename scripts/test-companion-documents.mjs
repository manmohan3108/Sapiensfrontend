import assert from 'node:assert/strict';
import test from 'node:test';
import { chatMessages } from '../src/app/core/services/chatMessages.ts';
import { canPreviewText, documentLinkTarget, referencedFiles } from '../src/app/components/shared/documentLinks.ts';

const id = '12345678-0123-4567-abcd-123456789abc';
const href = `/api/sapien/17/documents/${id}?view=original`;
const file = { id, name: 'Overview.md' };

test('prose alone does not create a downloadable document', () => {
  const [message] = chatMessages({ messages: [{ role: 'assistant', id: 'a', content: 'I prepared Overview.md' }] });
  assert.deepEqual(referencedFiles('17', message.attachments, message.content), []);
});

test('show recorded document references only once, including replies with no text', () => {
  const link = { label: file.name, reference: { memory_source: 'document_version', id } };
  const [message] = chatMessages({ messages: [{ role: 'assistant', id: 'a', content: '',
    source: { origin_references: [link, link, { reference: { memory_source: 'other', id } }] } }] });
  assert.deepEqual(referencedFiles('17', message.attachments, message.content), [file]);
  assert.deepEqual(referencedFiles('17', message.attachments, `[Overview](${href})`), []);
  assert.deepEqual(referencedFiles('17', message.attachments, `[Other](${href.replace('/17/', '/18/')})`), [file]);
});

test('only retained original links and valid reference IDs get file controls', () => {
  assert.deepEqual(documentLinkTarget(href), { sapienId: '17', reference: id });
  for (const path of [href + '&other=1', '/other' + href, href.replace('original', 'preview'), 'https://example.com' + href]) {
    assert.equal(documentLinkTarget(path), undefined);
  }
  assert.deepEqual(referencedFiles('17', [{ ...file, id: '../other' }], ''), []);
});

test('text previews use supported file extensions', () => {
  for (const name of ['Overview.MD', 'notes.markdown', 'items.csv', 'log.txt']) assert.equal(canPreviewText(name), true);
  for (const name of ['Overview.md.exe', 'data.xlsx', 'page.html', 'image.png']) assert.equal(canPreviewText(name), false);
});
