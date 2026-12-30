import test from 'node:test';
import assert from 'node:assert/strict';
import { startCamera } from '../src/app/components/workspace/cameraCapture.ts';
import { cameraPdf } from '../src/app/components/workspace/cameraPdf.ts';

function setup(t) {
  const request = Promise.withResolvers();
  const track = { stop: t.mock.fn() };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const player = { play: t.mock.fn() };
  const errors = [];
  const getUserMedia = t.mock.fn(() => request.promise);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  t.after(() => { delete navigator.mediaDevices; });
  const close = startCamera(player, error => errors.push(error));
  return { request, stream, player, track, close, errors, getUserMedia };
}

test('request video only, prefer the back camera and release the stream on close', async t => {
  const { request, stream, player, track, close, errors, getUserMedia } = setup(t);
  const [constraints] = getUserMedia.mock.calls[0].arguments;
  assert.equal(constraints.audio, false);
  assert.equal(constraints.video.facingMode.ideal, 'environment');
  request.resolve(stream);
  await request.promise;
  assert.equal(player.srcObject, stream);
  assert.equal(player.play.mock.callCount(), 1);
  close();
  assert.equal(player.srcObject, null);
  assert.equal(track.stop.mock.callCount(), 1);
  assert.deepEqual(errors, []);
});

test('late permission after cancellation stops the stream without starting a preview', async t => {
  const { request, stream, player, track, close } = setup(t);
  close();
  request.resolve(stream);
  await request.promise;
  assert.equal(track.stop.mock.callCount(), 1);
  assert.equal(player.play.mock.callCount(), 0);
});

test('permission denial gives a recovery action', async t => {
  const { request, close, errors } = setup(t);
  request.reject(new DOMException('denied', 'NotAllowedError'));
  await request.promise.catch(() => {});
  assert.match(errors[0], /Allow camera access/);
  close();
});

test('PDF preserves binary image bytes and cross-reference positions', async () => {
  const bytes = Buffer.from([255, 216, 0, 10, 128, 255, 217]);
  const file = cameraPdf(new Blob([bytes], { type: 'image/jpeg' }), 1200, 1600);
  assert.equal(file.type, 'application/pdf');
  assert.match(file.name, /\.pdf$/);
  const pdf = Buffer.from(await file.arrayBuffer()).toString('latin1');
  assert.ok(pdf.includes(bytes.toString('latin1')));
  const start = Number(pdf.match(/startxref\n(\d+)/)[1]);
  const lines = pdf.slice(start).split('\n');
  assert.equal(lines[0], 'xref');
  for (let id = 1; id <= 5; id++) {
    assert.ok(pdf.startsWith(id + ' 0 obj', Number(lines[id + 2].slice(0, 10))));
  }
  assert.throws(() => cameraPdf(new Blob(), 0, 0));
});
