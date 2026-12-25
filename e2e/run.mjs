// Loads the built extension in a real browser with a throwaway profile and drives it against mock Canvas pages.
// Usage: node e2e/run.mjs chromium|firefox   (CHROME_PATH / FIREFOX_PATH choose the browser)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';

const target = process.argv[2];
const firefox = target === 'firefox';
assert.ok(firefox || target === 'chromium', 'Usage: node e2e/run.mjs chromium|firefox');
const executablePath = [
  firefox ? process.env.FIREFOX_PATH : process.env.CHROME_PATH,
  ...(firefox
    ? ['C:/Program Files/Zen Browser/zen.exe', 'C:/Program Files/Mozilla Firefox/firefox.exe']
    : ['C:/Program Files/Google/Chrome/Application/chrome.exe']),
].find((p) => p && existsSync(p));
assert.ok(executablePath, `No browser found. Set ${firefox ? 'FIREFOX_PATH' : 'CHROME_PATH'}.`);

const temp = mkdtempSync(join(tmpdir(), 'canvas-e2e-'));
const profile = join(temp, 'profile');
const PORT = firefox ? 8138 : 8137;
const BASE = `http://localhost:${PORT}`;
execFileSync('node', ['build.mjs'], { env: { ...process.env, CANVAS_URL: BASE, OUT_DIR: join(temp, 'ext') } });
const ext = resolve(temp, 'ext', target);
// Firefox automation cannot open or look into an extension's page. This copy opens the page when the test
// visits /open-list, reports what the page shows to the test server, and clicks what the test server says.
if (firefox) {
  appendFileSync(join(ext, 'background.js'), `
chrome.tabs.onUpdated.addListener(async (id, change, tab) => {
  if (change.status !== 'complete' || tab.url !== '${BASE}/open-list') return;
  const own = (await chrome.tabs.query({})).filter((t) => t.url?.startsWith(chrome.runtime.getURL('')));
  await chrome.tabs.remove(own.map((t) => t.id));
  chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') });
});`);
  for (const script of ['newtab.js', 'settings.js']) appendFileSync(join(ext, script), `
const main = document.querySelector('main');
const report = () => fetch('${BASE}/report', { method: 'POST', body: document.body.innerText });
new MutationObserver(report).observe(document.body, { childList: true, subtree: true, characterData: true });
(async () => {
  for (;;) {
    const selector = await (await fetch('${BASE}/next-click')).text();
    const target = document.querySelector(selector);
    if (!target.matches('a')) target.click();
    await fetch('${BASE}/clicked');
    if (target.matches('a')) return target.click(); // Leaves the page, so it comes last.
  }
})();`);
}
const pages = `node_modules/.cache/pages-${target}.mjs`;
await build({ entryPoints: ['test/pages.ts'], outfile: pages, bundle: true, platform: 'node', format: 'esm', packages: 'external' });
const { coursesPage, gradesPage, defaults } = await import(`../${pages}`);

let signedIn = true;
/** Set to have Canvas forget the sign-in once a Grades page is asked for. */
let expires = false;
let slow = 0;
let canvasUp = true;
let grades = gradesPage(defaults.map((a) => (a.id === '12' ? { ...a, score: 8.5 } : a)));
const hits = [];
let reported = null;
let nextClick = Promise.withResolvers();
let clicked = () => {};
const server = http.createServer((req, res) => {
  if (req.url === '/report') {
    let text = '';
    req.on('data', (d) => (text += d)).on('end', () => { reported = text; res.end(); });
    return;
  }
  if (req.url === '/next-click') {
    return void nextClick.promise.then((selector) => {
      if (req.socket.destroyed) return;
      nextClick = Promise.withResolvers();
      res.end(selector);
    });
  }
  if (req.url === '/clicked') return void (res.end(), clicked());
  if (req.url === '/open-list') return res.end('ok');
  hits.push(req.url);
  if (req.url === '/favicon.ico') return res.writeHead(204).end();
  if (!canvasUp) return req.destroy();
  if (expires && req.url.endsWith('/grades')) signedIn = false;
  if (!signedIn && req.url !== '/login') return res.writeHead(302, { location: '/login' }).end();
  // A course without a Grades page leads to its home page.
  if (req.url === '/courses/102/grades') return res.writeHead(302, { location: '/courses/102' }).end();
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  if (req.url === '/login') return res.end('<h1>Log in</h1>');
  if (req.url === '/courses/101/grades') return void setTimeout(() => res.end(grades), slow);
  res.end(coursesPage());
});

let browser, listUrl;
async function launch() {
  browser = await puppeteer.launch({
    browser: firefox ? 'firefox' : 'chrome',
    executablePath, headless: true, userDataDir: profile,
    ...(firefox
      // Keeps this apart from a window that is already open.
      // The test add-on is a temporary one. The two settings keep its data after a restart, as a normal install does.
      ? {
          args: ['--no-remote'],
          extraPrefsFirefox: {
            'extensions.webextensions.keepStorageOnUninstall': true,
            'extensions.webextensions.keepUuidOnUninstall': true,
          },
        }
      : { pipe: true, enableExtensions: true }),
  });
  const id = await browser.installExtension(ext);
  listUrl = `chrome-extension://${id}/newtab.html`;
}

const step = async (name, run) => { await run(); console.log(`✓ ${name}`); };

/** Opens the extension's page and returns how to read its text and clear its data. */
async function openList() {
  const p = await browser.newPage();
  if (firefox) {
    reported = null;
    await p.goto(`${BASE}/open-list`);
    return {
      text: async () => reported ?? '',
      click: (selector) => new Promise((resolve) => { clicked = resolve; nextClick.resolve(selector); }),
    };
  }
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto(listUrl);
  return { page: p, text: () => p.$eval('body', (e) => e.innerText), click: async (selector) => { await p.bringToFront(); await p.click(selector); } };
}

async function shows(list, text) {
  const deadline = Date.now() + 8000;
  while (!(await list.text()).includes(text)) {
    assert.ok(Date.now() < deadline, `List never showed "${text}". It shows: ${await list.text()}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function gone(list, text) {
  const deadline = Date.now() + 8000;
  while (!(await list.text()) || (await list.text()).includes(text)) {
    assert.ok(Date.now() < deadline, `List still shows "${text}": ${await list.text()}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

try {
  await new Promise((r) => server.listen(PORT, r));
  await launch();
  console.log(`${await browser.version()} (${executablePath})`);
  const canvas = await browser.newPage();
  let tab = await openList();

  await step('starts empty', () => shows(tab, 'Nothing read yet'));
  const SYNCED = ['/courses/101/grades', '/courses/102/grades', '/courses/102'];
  const asked = () => hits.splice(0).filter((u) => u !== '/favicon.ico').sort();
  const until = async (what, check) => {
    for (const deadline = Date.now() + 40_000; !(await check()); await new Promise((r) => setTimeout(r, 100))) assert.ok(Date.now() < deadline, what);
  };
  /** How many tabs show a course, as only those of a sync do here. */
  const syncTabs = async () => (await browser.pages()).filter((p) => /\/courses\/\d/.test(p.url())).length;
  const tabsBack = () => until('the tabs of the sync were not closed', async () => await syncTabs() === 0);
  await step('Courses page appears on the open list, with upcoming courses', async () => {
    slow = 1500;
    await canvas.goto(`${BASE}/courses`);
    await shows(tab, 'Syncing');
    await shows(tab, 'Biology & Lab');
    assert.match(await tab.text(), /Chemistry\s+Not open yet/);
  });
  await step('Grades pages are read by themselves, titles shown as text', async () => {
    await shows(tab, 'Quiz <b>1</b>');
    const text = await tab.text();
    assert.match(text, /Past due, not submitted \(1\)[^()]*Lab/);
    assert.match(text, /Upcoming \(1\)[^()]*Essay/);
    assert.match(text, /Graded, late/);
    assert.match(text, /8\.5 \/ 10 · 85%/);
    assert.ok(!text.includes('private note'));
  });
  await step('the sync closes its tabs, says what it missed, and does not start again while browsing', async () => {
    await shows(tab, 'Synced just now, 1 missed');
    assert.equal(await syncTabs(), 0);
    assert.deepEqual(asked(), ['/courses', ...SYNCED].sort());
    await canvas.goto(`${BASE}/`);
    await canvas.goto(`${BASE}/courses`);
    await new Promise((r) => setTimeout(r, 1500));
    assert.deepEqual(asked(), ['/', '/courses']);
  });
  await step('the Sync button opens Canvas, and signing in there starts the sync', async () => {
    signedIn = false;
    await tab.click('#sync button');
    await until('Canvas did not open', () => hits.includes('/login'));
    await shows(tab, 'Synced just now');
    assert.deepEqual(asked(), ['/courses', '/login']);
    signedIn = true;
    // Slower than a page may stay silent and longer than the background script may idle, but not unfinished.
    slow = 35_000;
    await canvas.goto(`${BASE}/`);
    await until('no sync', () => hits.includes('/courses/101/grades'));
    await shows(tab, 'Syncing');
    await until('the slow page was given up', async () => !(await tab.text()).includes('Syncing'));
    await tabsBack();
    slow = 0;
    await shows(tab, 'Synced just now, 1 missed');
    assert.deepEqual(asked(), ['/', '/courses', ...SYNCED].sort());
  });
  await step('a sign-in that runs out stops the sync and keeps the data', async () => {
    if (firefox) {
      await canvas.goto(`${BASE}/open-list`); // Its page's one connection for clicks may have ended while waiting.
      await new Promise((r) => setTimeout(r, 1000));
    }
    await tab.click('#sync button');
    await until('no sync', () => hits.includes('/courses'));
    expires = true;
    await until('no sync', () => hits.includes('/login'));
    await until('still syncing', async () => !(await tab.text()).includes('Syncing') && await syncTabs() === 0);
    expires = false;
    signedIn = true;
    await shows(tab, 'Essay');
    asked();
  });
  await step('changed page layout keeps earlier data and says so', async () => {
    grades = gradesPage(defaults, { table: false });
    await canvas.goto(`${BASE}/courses/101/grades`);
    await shows(tab, 'Showing earlier data');
    assert.match(await tab.text(), /Essay/);
  });
  await step('signed out keeps earlier data', async () => {
    signedIn = false;
    await canvas.goto(`${BASE}/courses/101/grades`);
    assert.equal(new URL(canvas.url()).pathname, '/login');
    tab = await openList();
    await shows(tab, 'Essay');
    signedIn = true;
  });
  if (!firefox) await step('saves after Chrome stops the service worker', async () => {
    const isWorker = (t) => t.type() === 'service_worker' && t.url().startsWith('chrome-extension://');
    const worker = await (await browser.waitForTarget(isWorker)).worker();
    await worker.close();
    for (let i = 0; browser.targets().some(isWorker); i++) {
      assert.ok(i < 100, 'service worker did not stop');
      await new Promise((r) => setTimeout(r, 50));
    }
    grades = gradesPage([{ ...defaults[0], title: 'Essay v2' }]);
    await canvas.goto(`${BASE}/courses/101/grades`);
    await shows(tab, 'Essay v2');
    await shows(tab, 'No longer listed in Canvas');
  });
  await step('ticking Canvas work is saved without changing Canvas data', async () => {
    tab = await openList();
    await shows(tab, 'Essay');
    await tab.click('[data-widget=todo] input[type=checkbox]');
    await shows(tab, 'Finished (');
  });
  if (!firefox) {
    const { page } = tab;
    await step('adds a task, which also shows on the calendar', async () => {
      const day = new Date();
      const local = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      await page.type('[aria-label="New task"]', 'Buy lab coat');
      await page.$eval('[aria-label="New task due date"]', (e, value) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, value);
        e.dispatchEvent(new Event('input', { bubbles: true }));
      }, local);
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => ['todo', 'calendar'].every((w) =>
        document.querySelector(`[data-widget=${w}]`).innerText.includes('Buy lab coat')));
    });
    await step('a note typed just before the tab closes is kept', async () => {
      await page.type('[data-widget=notes] textarea', 'Room 2.410');
      await page.close();
      tab = await openList();
      await tab.page.waitForFunction(() => document.querySelector('[data-widget=notes] textarea')?.value === 'Room 2.410');
    });
  }
  await step('removes a widget', async () => {
    tab = await openList();
    await shows(tab, 'Courses');
    await tab.click('[aria-label="Courses options"]');
    await tab.click('[aria-label="Remove Courses"]');
    await gone(tab, 'Not open yet');
  });
  let arranged;
  if (!firefox) {
    const { page } = tab;
    const boxes = () => page.$$eval('.react-grid-item:not(.react-grid-placeholder)', (all) => all.map((e) => {
      const { x, y, width, height } = e.getBoundingClientRect();
      return { type: e.querySelector('[data-widget]').dataset.widget, x, y: y + scrollY, width, height };
    }));
    const settled = async () => {
      for (let last = ''; ;) {
        const now = JSON.stringify(await boxes());
        if (now === last) return JSON.parse(now);
        last = now;
        await new Promise((r) => setTimeout(r, 250));
      }
    };
    const drag = async (selector, dx, dy) => {
      await page.$eval(selector, (e) => e.scrollIntoView({ block: 'center' }));
      await settled();
      const { x, y, width, height } = await (await page.$(selector)).boundingBox();
      const from = [x + width / 2, y + height / 2];
      await page.mouse.move(...from);
      await page.mouse.down();
      await page.mouse.move(from[0] + dx, from[1] + dy, { steps: 10 });
      await page.mouse.up();
      return settled();
    };
    const apart = (list) => list.every((a, i) => list.slice(i + 1).every((b) =>
      a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y));
    const COURSES = '.react-grid-item:has([data-widget=courses])';
    if (process.env.SCREENSHOT) await page.screenshot({ path: process.env.SCREENSHOT, fullPage: true });
    await step('adds, resizes and moves widgets without overlap', async () => {
      await page.click('#add');
      await page.click('[aria-label="Add Courses"]');
      await page.keyboard.press('Escape');
      const added = await settled();
      assert.equal(added.length, 8);
      const courses = (list) => list.find((b) => b.type === 'courses');
      const resized = await drag(`${COURSES} > .react-resizable-handle-se`, -110, -150);
      assert.ok(courses(resized).width < courses(added).width && courses(resized).height < courses(added).height, 'did not resize');
      const moved = await drag(`${COURSES} .widget-bar h2`, 200, 0);
      assert.ok(courses(moved).x > courses(resized).x, 'did not move');
      for (const list of [added, resized, moved]) assert.ok(apart(list), `overlap: ${JSON.stringify(list)}`);
    });
    await step('moves and resizes with the keyboard', async () => {
      const courses = (list) => list.find((b) => b.type === 'courses');
      const before = courses(await settled());
      await page.focus('[aria-label="Move Courses"]');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.down('Shift');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.up('Shift');
      const list = await settled();
      assert.ok(courses(list).x > before.x && courses(list).width > before.width, 'did not move and resize');
      assert.ok(apart(list), `overlap: ${JSON.stringify(list)}`);
    });
    await step('configures a widget', async () => {
      await shows(tab, 'No longer listed in Canvas');
      await page.evaluate(() => [...document.querySelectorAll('[data-widget=assignments] .segments button')].find((b) => b.textContent === 'Pending').click());
      await gone(tab, 'No longer listed in Canvas');
      arranged = await settled();
    });
  }
  await browser.close();
  canvasUp = false;
  await launch();
  tab = await openList();
  await step('restart with Canvas unreachable still shows the list', () => shows(tab, 'Essay'));
  await step('restart keeps the layout', async () => {
    if (firefox) return gone(tab, 'Not open yet');
    await tab.page.waitForSelector('.react-grid-item');
    await new Promise((r) => setTimeout(r, 400));
    const now = await tab.page.$$eval('.react-grid-item', (all) => all.map((e) => {
      const { x, y, width, height } = e.getBoundingClientRect();
      return { type: e.querySelector('[data-widget]').dataset.widget, x, y: y + scrollY, width, height };
    }));
    // After a restart the widgets are listed in reading order.
    const byType = (list) => list.toSorted((a, b) => a.type.localeCompare(b.type));
    assert.deepEqual(byType(now), byType(arranged));
    await gone(tab, 'No longer listed in Canvas');
  });
  await step('restart keeps the tick, task and note', async () => {
    await shows(tab, 'Finished (');
    if (firefox) return;
    await shows(tab, 'Buy lab coat');
    assert.equal(await tab.page.$eval('[data-widget=notes] textarea', (e) => e.value), 'Room 2.410');
  });
  await step('clear removes the Canvas data and leaves personal data', async () => {
    const go = async (selector, next) => {
      await tab.click(selector);
      if (firefox) return shows(tab, next);
      await tab.page.waitForFunction((text) => document.querySelector('main')?.innerText.includes(text), {}, next);
    };
    await go('#settings', 'Clear Canvas data');
    await tab.click('#clear');
    await tab.click('#clear');
    await shows(tab, 'Nothing read yet');
    await go('a[href="newtab.html"]', 'at the top and sign in there');
    if (!firefox) await shows(tab, 'Buy lab coat');
  });
  await step('leaves the New Tab page alone', async () => {
    assert.equal(JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8')).chrome_url_overrides, undefined);
    if (firefox) return;
    const p = await browser.newPage();
    await p.goto('chrome://newtab');
    assert.equal(await p.$('#settings'), null);
    await p.close();
  });
  if (!firefox) await step('the toolbar button opens the workspace in a new tab', async () => {
    const before = (await browser.pages()).length;
    const worker = await (await browser.waitForTarget((t) => t.type() === 'service_worker')).worker();
    const opened = browser.waitForTarget((t) => t.type() === 'page' && t.url() === listUrl && t !== tab.page.target());
    await worker.evaluate('chrome.action.onClicked.dispatch({})');
    const p = await (await opened).page();
    await p.waitForSelector('#settings');
    assert.equal((await browser.pages()).length, before + 1);
    await p.close();
  });
  if (!firefox) await step('opens quickly with 500 assignments', async () => {
    canvasUp = true;
    grades = gradesPage(Array.from({ length: 500 }, (_, i) => ({ ...defaults[i % 4], id: String(1000 + i), title: `Item ${i}` })));
    const p = await browser.newPage();
    await p.goto(`${BASE}/courses/101/grades`);
    await shows(tab, 'Item 496');
    const start = Date.now();
    tab = await openList();
    await shows(tab, 'Item 496');
    const took = Date.now() - start;
    console.log(`  ${took} ms`);
    assert.ok(took < 3000, `took ${took} ms`);
  });
} finally {
  await browser?.close();
  server.close();
  try {
    rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (error) {
    // Do not let a file the browser still holds hide the test's own failure.
    console.warn(`Could not remove ${temp}: ${error.code}`);
  }
}
