// Usage: node scripts/benchmark-builds.mjs BASELINE_DIST CURRENT_DIST [RUNS]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const [baseline, current, count = '3'] = process.argv.slice(2);
if (!baseline || !current || !Number.isInteger(+count) || +count < 1) throw Error('Expected BASELINE_DIST CURRENT_DIST [RUNS]');
const roots = { baseline: resolve(baseline), current: resolve(current) };
const profiles = {
  '3G': { latency: 300, downloadThroughput: 750_000 / 8, uploadThroughput: 250_000 / 8 },
  '4G slow': { latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 },
  '4G fast': { latency: 40, downloadThroughput: 4_000_000 / 8, uploadThroughput: 3_000_000 / 8 },
};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const [, build, format, ...path] = url.pathname.split('/');
    if (!roots[build] || !['es', 'iife'].includes(format)) throw Error('Invalid path');
    if (!path.length || path[0] === '') {
      const script = format === 'es' ? '<script type="module" src="./assets/live2d-viewer.js"></script>' : '<script defer src="./assets/live2d-viewer.iife.js"></script>';
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>Viewer benchmark</title><style>body{margin:0}live2d-viewer{display:block;width:100vw;height:100vh}</style><script defer src="./core.js"></script>${script}</head><body><live2d-viewer data-testid="viewer"></live2d-viewer></body></html>`;
      res.writeHead(200, { 'content-type': 'text/html' }).end(html); return;
    }
    let file;
    if (path[0] === 'core.js') file = resolve('public/live2dcubismcore.min.js');
    else if (path[0] === 'model.zip') file = resolve('tests/e2e/fixtures/pacchivlnt.zip');
    else if (path[0] === 'assets') {
      file = resolve(roots[build], ...path.slice(1));
      if (!file.startsWith(roots[build] + '/')) throw Error('Invalid asset');
    } else throw Error('Not found');
    const data = await readFile(file);
    const type = extname(file) === '.js' ? 'text/javascript' : 'application/zip';
    const gzip = type === 'text/javascript' && req.headers['accept-encoding']?.includes('gzip');
    res.writeHead(200, { 'content-type': type, ...(gzip ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}) }).end(gzip ? gzipSync(data) : data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results = [];
try {
  for (const [profile, network] of Object.entries(profiles)) for (const format of ['iife', 'es']) for (let run = 0; run < +count; run++) for (const build of ['baseline', 'current']) {
    const context = await browser.newContext({ viewport: { width: 640, height: 480 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.start');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, ...network });
    await page.addInitScript(() => {
      window.benchmark = { lcp: null, longTasks: [] };
      new PerformanceObserver(list => { for (const e of list.getEntries()) window.benchmark.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver(list => { for (const e of list.getEntries()) window.benchmark.longTasks.push({ end: e.startTime + e.duration, duration: e.duration }); }).observe({ type: 'longtask', buffered: true });
    });
    const assets = new Set();
    page.on('response', response => { if (response.url().includes('/assets/') && response.ok()) assets.add(new URL(response.url()).pathname.split('/').pop()); });
    try {
      console.error('start', build, format, profile);
      await page.goto(`http://127.0.0.1:${port}/${build}/${format}/`, { waitUntil: 'load', timeout: 120000 });
      await page.locator('live2d-viewer').locator('canvas').waitFor({ state: 'visible', timeout: 120000 });
      await page.locator('live2d-viewer').evaluate(el => { el.archivePath = './model.zip'; });
      await page.getByTestId('status').filter({ hasText: 'Loaded model' }).waitFor({ state: 'attached', timeout: 120000 });
      const ready = await page.evaluate(() => performance.now());
      let quiet = true;
      try {
        await page.waitForFunction(readyTime => performance.now() - Math.max(readyTime, ...window.benchmark.longTasks.map(task => task.end)) >= 5000, ready, { timeout: 10000, polling: 250 });
      } catch (error) {
        if (error.name !== 'TimeoutError') throw error;
        quiet = false;
      }
      const timings = await page.evaluate(readyTime => {
        const nav = performance.getEntriesByType('navigation')[0];
        return { fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null, lcp: window.benchmark.lcp, ttfb: nav.responseStart, tti: Math.max(readyTime, ...window.benchmark.longTasks.map(task => task.end)), longTasks: window.benchmark.longTasks.length, longTaskMs: window.benchmark.longTasks.reduce((sum, task) => sum + task.duration, 0) };
      }, ready);
      let raw = 0, gzip = 0;
      for (const name of assets) { const data = await readFile(resolve(roots[build], name)); raw += data.length; gzip += gzipSync(data).length; }
      const { profile: cpuProfile } = await cdp.send('Profiler.stop');
      const idleIds = new Set(cpuProfile.nodes.filter(node => node.callFrame.functionName === '(idle)').map(node => node.id));
      const cpuMs = cpuProfile.timeDeltas.reduce((sum, delta, index) => sum + (idleIds.has(cpuProfile.samples[index]) ? 0 : delta), 0) / 1000;
      if (!quiet) timings.tti = null;
      const result = { profile, format, build, run: run + 1, ...timings, cpuMs, raw, gzip };
      results.push(result); console.log(JSON.stringify(result));
    } finally { await context.close(); }
  }
} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
const median = values => { const sorted = values.sort((a,b) => a-b); return sorted.length % 2 ? sorted[(sorted.length-1)/2] : (sorted[sorted.length/2-1]+sorted[sorted.length/2])/2; };
for (const profile of Object.keys(profiles)) for (const format of ['iife', 'es']) {
  const row = { profile, format };
  for (const metric of ['fcp', 'lcp', 'tti', 'ttfb', 'longTasks', 'longTaskMs', 'cpuMs', 'raw', 'gzip']) {
    const values = ['baseline', 'current'].map(build => results.filter(x => x.profile === profile && x.format === format && x.build === build).map(x => x[metric]));
    if (values.some(v => v.some(x => x == null))) { row[metric] = null; continue; }
    const [before, after] = values.map(median);
    row[metric] = { before, after, percent: before ? (after / before - 1) * 100 : null };
  }
  console.log('SUMMARY ' + JSON.stringify(row));
}
