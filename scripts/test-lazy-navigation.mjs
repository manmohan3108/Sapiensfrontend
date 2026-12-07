import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transformWithEsbuild } from 'vite';
import * as React from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import { PassThrough } from 'node:stream';

const load = async (source, name) => {
  const { code } = await transformWithEsbuild(source, name, { loader: 'tsx', jsx: 'transform', jsxFactory: 'React.createElement' });
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
};
globalThis.lazyTest = { React };
const helper = await readFile('src/app/components/navigation/lazyView.tsx', 'utf8');
const { lazyView } = await load('const {React}=globalThis.lazyTest; const {lazy,Suspense}=React;\n' + helper.replace(/^import .*;\r?\n/gm, ''), 'lazyView.tsx');
let calls = 0, resolve;
const View = lazyView(() => { calls++; return new Promise(done => { resolve = done; }); });
assert.equal(calls, 0, 'Declaring a route must not download its page');
async function render(Component, props, onShell) {
  let html = ''; const errors = [];
  await new Promise((done, reject) => {
    const output = new PassThrough(); output.on('data', data => { html += data; }); output.on('end', done); output.on('error', reject);
    const stream = renderToPipeableStream(React.createElement(Component, props), {
      onShellReady() { stream.pipe(output); onShell?.(); }, onShellError: reject, onError: error => { errors.push(error); },
    });
  });
  return { html, errors };
}
const first = await render(View, { name: 'Selected Sapien' }, () => {
  resolve({ default: props => React.createElement('p', null, props.name) });
});
assert(first.html.includes('role="status"')); assert(first.html.includes('Loading view…'));
assert(first.html.includes('Selected Sapien')); assert.equal(first.errors.length, 0);
const second = await render(View, { name: 'Another Sapien' });
assert.equal(calls, 1, 'Returning to a loaded route reuses its chunk'); assert(second.html.includes('Another Sapien'));
const failure = new Error('Chunk unavailable');
const failed = await render(lazyView(() => Promise.reject(failure)), {});
assert(failed.errors.includes(failure), 'Chunk failure must reach the route error boundary, not loop on reload');

// Exercise actual route definitions with inert page loaders and real guard props.
const pageLoaders = [];
const stubs = {
  createBrowserRouter: routes => routes,
  lazyView: loader => { pageLoaders.push(loader); return () => null; },
  ProtectedRoute: () => null, GuestRoute: () => null,
};
globalThis.lazyTest.stubs = stubs;
let routes = await readFile('src/app/routes.tsx', 'utf8');
const eagerPages = routes.match(/^import .*from ['"]\.\/pages\/[^'"]+['"];$/gm) || [];
assert.equal(eagerPages.length, 1, 'Only the public homepage remains eager to preserve its CSS cascade');
assert(eagerPages[0].includes('./pages/LandingDirectionsPage'));
routes = routes.replace(/^import \{([^}]+)\} from '[^']+';\r?\n/gm, (_, names) => names.split(',').map(name => `const ${name.trim()}=globalThis.lazyTest.stubs.${name.trim()} || (()=>null);`).join('\n') + '\n');
const { router } = await load('const {React}=globalThis.lazyTest;\n' + routes, 'routes.tsx');
assert.equal(pageLoaders.length, 11);
function guard(path) {
  const parent = router.find(route => route.children?.some(child => child.path === path)); assert(parent, path);
  if (parent.Component === stubs.ProtectedRoute) return {};
  const element = parent.Component(); assert.equal(element.type, stubs.ProtectedRoute); return element.props;
}
for (const path of ['/workspace', '/connections']) assert.notEqual(guard(path).selection, false);
for (const path of ['/analyse', '/analyse/:section', '/admin/analyse', '/admin/analyse/:section', '/admin/simulations', '/admin/simulations/:runId/world/*']) assert.equal(guard(path).analysis, true);
assert.deepEqual(guard('/admin').roles, ['admin']);
assert.equal(guard('/home').selection, false); assert.equal(guard('/account/profile').selection, false);
const guest = router.find(route => route.Component === stubs.GuestRoute);
assert.deepEqual(guest.children.map(route => route.path), ['/login', '/register']);
delete globalThis.lazyTest;
console.log('Lazy navigation checks passed: deferred downloads, fallback, props, cached return visits, failed imports, and route permissions.');
