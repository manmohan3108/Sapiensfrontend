import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transformWithEsbuild } from 'vite';
import * as React from 'react';

const h = { refs: [], index: 0, effects: [], layouts: [], timers: new Map(), next: 0 };
class Input { constructor(type = 'text') { this.type = type; this.name = 'q'; this.selectionStart = 2; this.selectionEnd = 2; } }
class Select extends Input {}
const doc = { body: {}, activeElement: null }; doc.activeElement = doc.body;
globalThis.autoFilterTest = { h, React, Input, Select, doc };
const source = (await readFile(new URL('../src/app/components/analyse/AutoFilterForm.tsx', import.meta.url), 'utf8')).replace(/^import .*;\r?\n/gm, '');
const prelude = `const {h,React,Input:HTMLInputElement,Select:HTMLSelectElement,doc:document}=globalThis.autoFilterTest;
const useRef=value=>h.refs[h.index++] ||= {current:value};
const useEffect=fn=>h.effects.push(fn),useLayoutEffect=fn=>h.layouts.push(fn);
const setTimeout=(fn,delay)=>{const id=++h.next;h.timers.set(id,{fn,delay});return id;};
const clearTimeout=id=>h.timers.delete(id);`;
const { code } = await transformWithEsbuild(prelude + source, 'AutoFilterForm.tsx', { loader: 'tsx', jsx: 'transform', jsxFactory: 'React.createElement' });
const { AutoFilterForm } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
let submissions = 0, valid = true;
const render = key => { h.index = 0; return AutoFilterForm({ resetKey: key, onSubmit: () => submissions++ }); };
let tree = render('first');
const form = { checkValidity: () => valid, requestSubmit: () => tree.props.onSubmit({ preventDefault() {}, currentTarget: form }), contains: () => true };
h.refs[0].current = form;
const flush = () => { const timers = [...h.timers.values()]; h.timers.clear(); timers.forEach(t => t.fn()); };
tree.props.onChange({ target: new Select() });
assert.equal([...h.timers.values()][0].delay, 0); flush(); assert.equal(submissions, 1);
tree.props.onChange({ target: new Input() }); tree.props.onChange({ target: new Input() });
assert.equal(h.timers.size, 1); assert.equal([...h.timers.values()][0].delay, 400);
flush(); assert.equal(submissions, 2);
valid = false; tree.props.onChange({ target: new Input('number') }); flush(); assert.equal(submissions, 2);
valid = true; tree.props.onCompositionStart(); tree.props.onChange({ target: new Input() }); assert.equal(h.timers.size, 0);
tree.props.onCompositionEnd(); flush(); assert.equal(submissions, 3);
tree.props.onChange({ target: new Input() }); tree.props.onClickCapture({ target: { closest: () => ({}) } });
flush(); assert.equal(submissions, 3, 'Reset/clear cancels pending typed filters');
tree.props.onChange({ target: new Input() }); h.effects[0]()(); flush();
assert.equal(submissions, 3, 'Unmount or scope change cancels pending filters');
// A keyed form refresh preserves the text selection without scrolling.
const input = new Input(); doc.activeElement = input;
tree.props.onSubmit({ preventDefault() {}, currentTarget: form });
doc.activeElement = doc.body;
let focused = false, selection;
input.focus = options => { focused = options.preventScroll; };
input.setSelectionRange = (...args) => { selection = args; };
tree = render('next'); h.refs[0].current = { ...form, elements: { namedItem: () => input } };
h.layouts.at(-1)(); assert(focused); assert.deepEqual(selection, [2, 2]);
delete globalThis.autoFilterTest;
console.log('Automatic filter timing, validation, composition, cancellation and focus checks passed.');
