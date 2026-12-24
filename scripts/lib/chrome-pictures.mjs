// Turns big SVGs into PNGs with the Google Chrome on this computer. A
// painted sky has some 75,000 strokes: Chrome draws one in half a second,
// sharp takes twenty. The hidden page draws each SVG on a canvas and hands
// back its pixels; screenshots of pages this heavy come out with tiles in
// the wrong place now and then.
import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';

const CHROME =
  process.env.CHROME_PATH ??
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
  ].find((candidate) => existsSync(candidate));

/** Runs inside the page. */
async function draw(svg, width, height) {
  const url = URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'}));
  const image = new Image(width, height);
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(image, 0, 0, width, height);
  URL.revokeObjectURL(url);
  return canvas.toDataURL('image/png').split(',')[1];
}

/**
 * @param {Array<{svg: string, width: number, height: number}>} jobs pixels
 * @returns {Promise<Buffer[]>} PNGs in the same order
 */
export async function chromePictures(jobs) {
  if (!CHROME) throw new Error('Google Chrome not found; set CHROME_PATH.');
  const profile = mkdtempSync(path.join(tmpdir(), 'chrome-pictures-'));
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      'about:blank',
    ],
    {stdio: ['ignore', 'ignore', 'pipe']},
  );
  try {
    const address = await new Promise((resolve, reject) => {
      let text = '';
      chrome.once('exit', () => reject(new Error('Chrome closed too early.')));
      chrome.stderr.on('data', (data) => {
        text += data;
        const match = text.match(/ws:\/\/\S+/);
        if (match) resolve(match[0]);
      });
    });
    const socket = new WebSocket(address);
    await new Promise((resolve) => (socket.onopen = resolve));
    let id = 0;
    const waiting = new Map();
    socket.onmessage = ({data}) => {
      const message = JSON.parse(data);
      if (!message.id) return;
      const {resolve, reject} = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    };
    const send = (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        waiting.set(++id, {resolve, reject});
        socket.send(JSON.stringify({id, method, params, sessionId}));
      });
    const out = new Array(jobs.length);
    let next = 0;
    // Each page is its own process, so four draw side by side.
    const page = async () => {
      const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
      const {sessionId} = await send('Target.attachToTarget', {
        targetId,
        flatten: true,
      });
      const {result: window} = await send(
        'Runtime.evaluate',
        {expression: 'globalThis'},
        sessionId,
      );
      while (next < jobs.length) {
        const index = next++;
        const {svg, width, height} = jobs[index];
        const {result, exceptionDetails} = await send(
          'Runtime.callFunctionOn',
          {
            functionDeclaration: draw.toString(),
            objectId: window.objectId,
            arguments: [{value: svg}, {value: width}, {value: height}],
            awaitPromise: true,
            returnByValue: true,
          },
          sessionId,
        );
        if (exceptionDetails) {
          throw new Error(exceptionDetails.exception?.description ?? 'Chrome failed');
        }
        out[index] = Buffer.from(result.value, 'base64');
      }
    };
    await Promise.all(Array.from({length: Math.min(4, jobs.length)}, page));
    return out;
  } finally {
    const closed = new Promise((resolve) => chrome.once('exit', resolve));
    chrome.kill();
    await closed;
    rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
  }
}
