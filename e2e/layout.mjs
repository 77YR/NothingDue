// Moves and resizes widgets with a real mouse. Puppeteer cannot look into extension pages in Firefox, so this serves the
// built pages from a local address with sample data. Builds into a temporary folder.
// Usage: node e2e/layout.mjs chromium|firefox     SCREENSHOTS=folder saves pictures.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';

const firefox = process.argv[2] === 'firefox';
const executablePath = process.env.BROWSER_PATH
  ?? (firefox ? 'C:/Program Files/Zen Browser/zen.exe' : 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const PORT = firefox ? 8161 : 8162;
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2' };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const dist = mkdtempSync(join(tmpdir(), 'layout-ext-'));
execFileSync('node', ['build.mjs'], { env: { ...process.env, OUT_DIR: dist } });

const sample = (await build({
  stdin: { contents: SAMPLE(), resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'iife', globalName: 'sample',
})).outputFiles[0].text;

const server = http.createServer((req, res) => {
  const file = req.url === '/' ? 'newtab.html' : req.url.slice(1);
  if (file === 'sample') return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html>');
  try {
    let body = readFileSync(join(dist, 'firefox', file));
    if (extname(file) === '.html') {
      body = body.toString().replace('<script', '<script>window.chrome = { permissions: { contains: async () => true } }</script><script');
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(PORT, r));

const browser = await puppeteer.launch({
  browser: firefox ? 'firefox' : 'chrome', headless: true, executablePath, userDataDir: mkdtempSync(join(tmpdir(), 'layout-')),
  ...(firefox ? { args: ['--no-remote'] } : {}),
});
let failed = false;
try {
  console.log(await browser.version());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => {
    if (process.env.SCREENSHOTS) await page.evaluate(() => document.fonts.ready.then(() => null));
    if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, `${firefox ? 'zen' : 'chrome'}-${name}.png`) });
  };
  const step = async (name, run) => { await run(); console.log(`✓ ${name}`); };
  const item = (type) => `.react-grid-item:has([data-widget=${type}])`;
  const edge = (type, side) => `${item(type)} > .react-resizable-handle-${side}`;
  const boxes = () => page.$$eval('.react-grid-item:not(.react-grid-placeholder)', (all) => Object.fromEntries(all.map((e) => {
    const { x, y, width, height } = e.getBoundingClientRect();
    return [e.querySelector('[data-widget]').dataset.widget, [x, y + scrollY, width, height].map(Math.round)];
  })));
  const settled = async () => {
    for (let last = ''; ;) {
      const now = JSON.stringify(await boxes());
      if (now === last) return JSON.parse(now);
      last = now;
      await pause(250);
    }
  };
  const drag = async (selector, dx, dy, picture) => {
    await page.$eval(selector, (e) => e.scrollIntoView({ block: 'center' }));
    const { x, y, width, height } = await (await page.$(selector)).boundingBox();
    const from = [x + width / 2, y + height / 2];
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + dx, from[1] + dy, { steps: 10 });
    if (picture) { await pause(250); await shot(picture); }
    await page.mouse.up();
    const after = await settled();
    const list = Object.values(after);
    assert.ok(list.every((a, i) => list.slice(i + 1).every((b) =>
      a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1])), `overlap: ${JSON.stringify(after)}`);
    return after;
  };
  const width = (w) => page.setViewport({ width: w, height: 900 });

  await width(1280);
  await page.goto(`http://localhost:${PORT}/sample`);
  await page.evaluate(`${sample}; sample.save()`);
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForSelector('.react-grid-item');
  let before = await settled();
  await shot('workspace');

  await step('resize corners can be seen without hovering', async () => {
    const look = await page.$eval(edge('notes', 'se'), (e) => ({
      opacity: getComputedStyle(e).opacity, mark: getComputedStyle(e, '::after').backgroundImage, size: e.getBoundingClientRect().width,
    }));
    assert.equal(look.opacity, '1');
    assert.match(look.mark, /gradient/);
    assert.ok(look.size >= 24, `only ${look.size}px`);
  });
  await step('resizes by the right edge, bottom edge and corner', async () => {
    let after = await drag(edge('calendar', 'e'), -210, 0, 'resizing');
    assert.ok(after.calendar[2] < before.calendar[2], 'right edge did nothing');
    before = after;
    after = await drag(edge('calendar', 's'), 0, 212);
    assert.ok(after.calendar[3] > before.calendar[3], 'bottom edge did nothing');
    before = after;
    after = await drag(edge('calendar', 'se'), 110, -212);
    assert.ok(after.calendar[2] > before.calendar[2] && after.calendar[3] < before.calendar[3], 'corner did nothing');
    before = after;
  });
  await step('moves by the title bar', async () => {
    const after = await drag('[data-widget=notes] .widget-bar h2', -800, 0, 'moving');
    assert.ok(after.notes[0] < before.notes[0], 'did not move');
    before = after;
  });
  await step('dragging inside a widget moves nothing', async () => {
    assert.deepEqual(await drag('[data-widget=notes] textarea', 300, 0), before);
  });
  await step('resizes from the widget menu', async () => {
    await page.click('[aria-label="Notes options"]');
    await pause(200);
    await shot('menu');
    await page.click(`${item('notes')} [aria-label="Increase width"]`);
    const after = await settled();
    assert.ok(after.notes[2] > before.notes[2], 'did not get wider');
    assert.ok(await page.$eval(`${item('notes')} .panel`, (e) => e.matches(':popover-open')), 'the menu closed');
    await page.keyboard.press('Escape');
    before = after;
  });
  await step('widget menus keep their fields inside, with long course names', async () => {
    await page.evaluate(() => document.querySelector('[data-widget=assignments]').scrollIntoView({ block: 'center' }));
    await page.click('[aria-label="Assignments options"]');
    await pause(250);
    await shot('assignments-menu');
    const { panel, fields, scroll } = await page.$eval(`${item('assignments')} .panel`, (e) => ({
      panel: e.getBoundingClientRect().toJSON(), scroll: e.scrollWidth - e.clientWidth,
      fields: [...e.querySelectorAll('select, button')].map((f) => f.getBoundingClientRect().toJSON()),
    }));
    await page.keyboard.press('Escape');
    assert.ok(scroll <= 0 && fields.every((f) => f.left >= panel.left && f.right <= panel.right), `sticks out: ${JSON.stringify({ panel, fields })}`);
    await page.evaluate(() => scrollTo(0, 0));
  });
  await step('cells shown while arranging are about square and line up with the widgets', async () => {
    const { x, y } = await (await page.$('[data-widget=notes] .widget-bar h2')).boundingBox();
    await page.mouse.move(x + 5, y + 5);
    await page.mouse.down();
    await page.mouse.move(x + 25, y + 5, { steps: 5 });
    const cell = await page.$eval('.workspace.arranging', (e) => {
      const [column, row] = getComputedStyle(e).backgroundSize.split(', ');
      return [parseFloat(column), parseFloat(row.split(' ')[1])];
    });
    await shot('cells');
    await page.keyboard.press('Escape');
    await page.mouse.move(x + 5, y + 5);
    await page.mouse.up();
    assert.ok(cell[0] / cell[1] > 0.8 && cell[0] / cell[1] < 1.25, `cells are ${cell}`);
    before = await settled();
    assert.ok(Object.values(before).every((b) => Math.abs((b[3] + 20) / cell[1] - Math.round((b[3] + 20) / cell[1])) < 0.02), 'rows do not line up');
  });
  const inPage = (text) => page.evaluate((t) => document.body.innerText.includes(t), text);
  const fits = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${where} scrolls sideways`);
  const press = (scope, text) => page.evaluate((s, t) =>
    [...document.querySelectorAll(`${s} button`)].find((b) => b.textContent === t).click(), scope, text);
  await step('Grades switches between list, graph and GPA on the widget, and its menu has the weights', async () => {
    await page.$eval(item('grades'), (e) => e.scrollIntoView({ block: 'center' }));
    await shot('grades-list');
    for (const [label, name] of [['Graph', 'graph'], ['GPA', 'gpa']]) {
      await press('[data-widget=grades] .widget-body', label);
      await page.waitForSelector('[data-widget=grades] .chart');
      await pause(250);
      const { x, y, width: w, height: h } = await (await page.$('[data-widget=grades] .chart')).boundingBox();
      await page.mouse.move(x + w * 0.6, y + h / 2);
      await page.waitForSelector('[data-widget=grades] .chart-note');
      await shot(`grades-${name}`);
      const over = await page.$eval('[data-widget=grades] .widget-body', (e) => e.scrollWidth - e.clientWidth);
      assert.ok(over <= 0, `${name} is ${over}px too wide`);
      await page.mouse.move(2, 2);
    }
    await press('[data-widget=grades] .widget-body', 'List');
    await page.click('[aria-label="Grades options"]');
    await pause(250);
    await shot('grades-menu');
    const menu = await page.$eval(`${item('grades')} .panel`, (e) => ({ over: e.scrollWidth - e.clientWidth, links: [...e.querySelectorAll('a')].map((a) => a.textContent) }));
    assert.ok(menu.over <= 0, 'the menu content sticks out');
    assert.deepEqual(menu.links, ['Weights']);
  });
  await step('only Weights goes to Settings, and weights are copied to another course', async () => {
    await page.click(`${item('grades')} .panel a`);
    await page.waitForSelector('main nav [aria-current]');
    assert.ok((await page.url()).endsWith('settings.html#grades'));
    await pause(250);
    await page.click('main nav a[href="#grades/1"]');
    await page.waitForSelector('main nav a[href="#grades/1"][aria-current]');
    await pause(150);
    await shot('settings-grades');
    await fits('Grades settings');
    assert.ok(await inPage('The weights add up to 100%.'));
    await page.click('summary');
    await page.evaluate(() => [...document.querySelectorAll('label')].find((l) => l.textContent === 'Computer Architecture').querySelector('input').click());
    await press('.group', 'Copy to 1 course');
    await page.waitForSelector('[role=status]');
    await page.$eval('[role=status]', (e) => e.scrollIntoView({ block: 'center' }));
    await shot('settings-copied');
    await page.click('main nav a[href="#grades/2"]');
    await page.waitForFunction(() => location.hash === '#grades/2' && document.querySelector('[aria-label="Exams weight"]')?.value === '60');
  });
  await step('every Settings section fits, also in a narrow window', async () => {
    for (const w of [420, 1280]) {
      await width(w);
      for (const name of ['personal', 'appearance', 'courses', 'widgets', 'grades']) {
        await page.click(`nav a[href="#${name}"]`);
        await page.waitForSelector(`nav a[href="#${name}"][aria-current]`);
        await pause(100);
        await fits(name);
        const [ink, ground] = await page.$eval('main nav [aria-current]', (e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
        const plain = await page.$eval('main nav a:not([aria-current])', (e) => getComputedStyle(e).color);
        assert.ok(ink !== plain && ground === await page.$eval('main nav', (e) => {
          const probe = e.appendChild(document.createElement('i'));
          probe.style.backgroundColor = 'var(--accent)';
          const color = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return color;
        }), `the selected section loses its color under the pointer: ${ink} on ${ground}`);
        await shot(`settings-${name}-${w}`);
      }
    }
  });
  await step('a change on the Settings page shows on the workspace', async () => {
    await page.click('nav a[href="#widgets"]');
    await page.waitForSelector('[data-settings=grades]');
    // Leaves in the same instant as the change, before it can have been saved.
    await page.evaluate(() => {
      const select = document.querySelector('[data-settings=grades] select');
      select.value = '4';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      setTimeout(() => document.querySelector('a[href="newtab.html"]').click());
    });
    await page.waitForSelector('.react-grid-item');
    await settled();
    const text = await page.$eval('[data-widget=grades] .widget-body', (e) => e.innerText);
    assert.ok(text.includes('World History') && !text.includes('Organic'), text);
  });
  await step('Canvas links open in a new tab', async () => {
    const here = page.url();
    const outside = await page.$$eval('main a', (all) => all.filter((a) => !a.href.startsWith(location.origin)).map((a) => a.target));
    assert.ok(outside.length > 5 && outside.every((t) => t === '_blank'), `targets: ${outside}`);
    const opened = new Promise((r) => page.once('popup', r));
    await page.$eval('[data-widget=assignments] li a', (a) => a.scrollIntoView({ block: 'center' }));
    await page.click('[data-widget=assignments] li a');
    const tab = await opened;
    assert.equal(page.url(), here);
    await tab.close();
    await page.bringToFront();
    await page.evaluate(() => scrollTo(0, 0));
  });
  await step('the Grades page: GPA, course pages, what-if and weights', async () => {
    await page.click('#grades');
    await page.waitForSelector('.sections .chart');
    await fits('Grades');
    await shot('gradespage-overall');
    await page.select('[aria-label^="Try a grade in Linear"]', 'A');
    await page.waitForFunction(() => document.body.innerText.includes('what-if GPA'));
    await page.type('[aria-label="Target GPA"]', '3.5');
    await page.$eval('[aria-label="Target GPA"]', (e) => e.scrollIntoView({ block: 'center' }));
    await pause(150);
    await shot('gradespage-overall-need');
    await page.click('main nav a[href="#1"]');
    await page.waitForSelector('[aria-label="What if: Midterm 1"]');
    await pause(200);
    await shot('gradespage-course');
    await page.type('[aria-label="What if: Midterm 1"]', '100');
    await page.waitForFunction(() => document.body.innerText.includes('what-if grade, now'));
    for (const [i, name] of ['whatif', 'need', 'calculator', 'weights'].entries()) {
      await page.evaluate((n) => document.querySelectorAll('.sections h2')[n + 1].scrollIntoView(), i);
      await pause(150);
      await shot(`gradespage-${name}`);
    }
    await page.click('[aria-label="Homework weight"]');
    await page.keyboard.type('50');
    await page.evaluate(() => document.querySelector('a[href="settings.html"]').click());
    await page.waitForSelector('nav a[href="#grades"]');
    await page.click('nav a[href="#grades"]');
    await page.waitForSelector('main nav a[href="#grades/1"]');
    await page.click('main nav a[href="#grades/1"]');
    await page.waitForFunction(() => document.querySelector('[aria-label="Homework weight"]')?.value === '50');
    await page.goto(`http://localhost:${PORT}/grades.html`);
    await page.waitForSelector('.sections .chart');
    assert.ok(!(await inPage('what-if GPA')), 'a what-if was kept after leaving');
    await width(420);
    for (const id of ['overall', '1', '2']) {
      await page.click(`main nav a[href="#${id}"]`);
      await pause(250);
      await fits(`Grades page ${id}`);
      await shot(`gradespage-420-${id}`);
    }
    await width(1280);
    await page.evaluate(() => document.querySelector('a[href="newtab.html"]').click());
    await page.waitForSelector('.react-grid-item');
    await settled();
  });
  await step('Today and What changed show the sample work, and seen changes move away', async () => {
    const body = (type) => page.$eval(`[data-widget=${type}] .widget-body`, (e) => e.innerText);
    for (const type of ['today', 'changes']) {
      const over = await page.$eval(`[data-widget=${type}] .widget-body`, (e) => e.scrollWidth - e.clientWidth);
      assert.ok(over <= 0, `${type} is ${over}px too wide`);
    }
    assert.match(await body('today'), /Lab 4 report[^]*Problem Set 9/);
    const text = await body('changes');
    for (const part of ['Due date moved', 'Grade changed', 'New assignment']) assert.ok(text.includes(part), text);
    await press('[data-widget=changes]', 'Mark all as seen');
    await page.waitForFunction(() => !document.querySelector('[data-widget=changes]').innerText.includes('Mark all as seen'));
    await shot('today');
  });
  await step('the Work page: timer, task, link, and it fits', async () => {
    await page.click('#work');
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Work');
    await press('main', 'Start');
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Pause'));
    await page.type('[aria-label="Link address"]', 'javascript:alert(1)');
    await page.keyboard.press('Enter');
    await pause(200);
    assert.equal(await page.$$eval('main a', (all) => all.filter((a) => !/^https?:/.test(a.href)).length), 0);
    await page.$eval('[aria-label="Link address"]', (e) => e.select());
    await page.type('[aria-label="Link address"]', 'example.com/library');
    await page.keyboard.press('Enter');
    await page.waitForSelector('main a[href="https://example.com/library"]');
    await fits('Work');
    await shot('work');
    await width(420);
    await pause(250);
    await fits('Work in a narrow window');
    await shot('work-420');
    await width(1280);
    await page.reload();
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Pause'));
    await page.evaluate(() => document.querySelector('a[href="newtab.html"]').click());
    await page.waitForSelector('.react-grid-item');
    await settled();
  });
  await step('the bar is the same on every page, and everything is within 3 clicks', async () => {
    const pages = [['workspace', 'newtab'], ['work', 'work'], ['grades', 'grades'], ['settings', 'settings']];
    const at = async (name) => {
      await page.waitForFunction((n) => location.pathname === `/${n}.html` && document.querySelector('main h1'), {}, name);
      await page.waitForFunction(() => document.readyState === 'complete');
    };
    for (const w of [1280, 420]) {
      await width(w);
      let bar;
      for (const [id, name] of pages) {
        await page.goto(`http://localhost:${PORT}/${name}.html`);
        await at(name);
        await page.evaluate(() => document.fonts.ready.then(() => null));
        const now = await page.evaluate(() => ({
          links: [...document.querySelectorAll('.banner a')].map((a) => { const { x, y, width: wide, height } = a.getBoundingClientRect(); return [a.textContent, x, y, wide, height].join(); }),
          title: document.querySelector('main h1').getBoundingClientRect().x,
        }));
        assert.equal(await page.$eval('.banner [aria-current]', (a) => a.id), id);
        const [ink, plain] = await page.evaluate(() => ['.banner [aria-current]', '.banner a:not(.brand, [aria-current])'].map((q) => getComputedStyle(document.querySelector(q)).color));
        assert.notEqual(ink, plain, 'the current page is as pale as the others, on a colored ground');
        assert.deepEqual(now, bar ??= now, `the bar or title moves on ${name}`);
        // One click from any page to any other, also from the bottom of a long page.
        for (const [to, target] of pages) {
          await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
          await page.click(`#${to}`);
          await at(target);
          await page.goto(`http://localhost:${PORT}/${name}.html`);
          await at(name);
        }
      }
    }
    await width(1280);
    await page.click('#settings');
    await at('settings');
    await page.click('main nav a[href="#grades"]');
    await page.waitForSelector('main nav a[href="#grades/2"]');
    await page.click('main nav a[href="#grades/2"]');
    await page.waitForSelector('[aria-label="Exams weight"]');
    await page.click('#grades');
    await at('grades');
    await page.click('main nav a[href="#2"]');
    await page.waitForSelector('[aria-label="Exams weight"]');
    await page.click('.brand');
    await at('newtab');
    await page.waitForSelector('.react-grid-item');
    await settled();
  });
  await step('a narrow window has its own arrangement', async () => {
    await width(760);
    const narrow = await settled();
    await shot('narrow');
    const after = await drag(edge('courses', 'se'), -260, 0);
    assert.ok(after.courses[2] < narrow.courses[2], 'cannot resize in a narrow window');
    await width(1280);
    assert.deepEqual(await settled(), before);
    await width(760);
    assert.deepEqual(await settled(), after);
  });
  await step('one column in a very narrow window, and height can change', async () => {
    await width(420);
    const phone = await settled();
    assert.equal(new Set(Object.values(phone).map((b) => b[0])).size, 1);
    const after = await drag(edge('courses', 's'), 0, 212);
    assert.ok(after.courses[3] > phone.courses[3], 'cannot resize in one column');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page scrolls sideways');
    await shot('phone');
    await width(1280);
  });
  await step('the arrangement is still there after a reload', async () => {
    await page.reload();
    await page.waitForSelector('.react-grid-item');
    assert.deepEqual(await settled(), before);
  });
  if (process.env.SCREENSHOTS) {
    await page.evaluate(() => scrollTo(0, 0));
    await page.click('#add');
    await pause(300);
    await shot('add');
    await page.keyboard.press('Escape');
    for (const theme of ['light', 'dark', 'pine', 'midnight', 'mocha']) {
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await pause(200);
      await shot(theme);
    }
  }
  assert.deepEqual(errors, []);
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);

function SAMPLE() {
  return `
    import { openStore, saveResult } from './src/store';
    import { openPersonal, put } from './src/personal-store';
    const at = (days, hour = 23, minute = 59) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, minute, 0, 0); return d.toISOString(); };
    const status = (over = {}) => ({ submitted: false, state: 'unsubmitted', late: false, missing: false, excused: false, ...over });
    const names = ['Linear Algebra and Matrix Methods for Students of Engineering and Science, Section 1, Spring', 'Computer Architecture', 'Organic Chemistry', 'World History'];
    const work = [
      [['Problem Set 9', 1], ['Quiz 7', -2, { submitted: true }], ['Problem Set 10', 8], ['Final review', 11]],
      [['Lab 4 report', -1], ['Cache simulator', 3], ['Pipeline homework', 6]],
      [['Pre-lab 6', 1, {}, 9], ['Mechanisms worksheet', 4], ['Reading 12', 1, { submitted: true }]],
      [['Essay draft', 5], ['Map quiz', 9]],
    ];
    const scores = [
      [['Problem Set 6', -40, 82, 'Homework'], ['Midterm 1', -32, 74, 'Exams'], ['Problem Set 7', -20, 95, 'Homework'], ['Midterm 2', -9, 91, 'Exams']],
      [['Lab 1 report', -44, 91, 'Homework'], ['Lab 2 report', -27, 88, 'Homework'], ['Midterm', -15, 79, 'Exams']],
      [['Pre-lab 4', -30, 100, 'Labs'], ['Exam 1', -18, 68, 'Exams']],
      [['Primary source essay', -25, 93, 'Essays']],
    ];
    export async function save() {
      const db = await openStore(), origin = 'http://localhost';
      const read = (r) => saveResult(db, origin, { ok: true, read: { userId: '7', ...r } }, new Date().toISOString());
      await read({ page: 'courses', courses: names.map((name, i) => ({ id: String(i + 1), name, term: 'Spring', enrollment: 'current', canOpen: true })) });
      for (const [c, list] of work.entries()) {
        await read({ page: 'grades', courseId: String(c + 1), gradingPeriodId: null, assignments: list.map(([title, days, over, hour], i) =>
          ({ id: String((c + 1) * 100 + i), title, dueAt: at(days, hour), status: status(over) }))
          .concat(scores[c].map(([title, days, score, kind], i) => ({
            id: String((c + 1) * 100 + 50 + i), title, dueAt: at(days), status: status({ submitted: true, state: 'graded' }), omitted: false,
            grade: { score, pointsPossible: 100, hidden: false, text: null },
            group: { name: kind, weight: c === 0 ? { Homework: 40, Exams: 60 }[kind] : null, dropLowest: 0, dropHighest: 0, neverDrop: [] },
          }))) });
      }
      // The second visit to a page finds a moved date, a changed grade and new work.
      await new Promise((r) => setTimeout(r, 5));
      const known = scores[3][0];
      await read({ page: 'grades', courseId: '4', gradingPeriodId: null, assignments: [
        { id: '400', title: 'Essay draft', dueAt: at(7), status: status() }, { id: '401', title: 'Map quiz', dueAt: at(9), status: status() },
        { id: '402', title: 'Reading journal', dueAt: at(3), status: status() },
        { id: '450', title: known[0], dueAt: at(known[1]), status: status({ submitted: true, state: 'graded' }), omitted: false,
          grade: { score: 96, pointsPossible: 100, hidden: false, text: null }, group: { name: 'Essays', weight: null, dropLowest: 0, dropHighest: 0, neverDrop: [] } },
      ] });
      db.close();
      const mine = await openPersonal();
      await put(mine, 'tasks', { id: 't1', title: 'Book study room', dueAt: at(2), priority: 'none', done: false, createdAt: at(0) });
      await put(mine, 'notes', { id: 'n1', text: 'Office hours moved to Thursday, 3 pm.', updatedAt: at(0) });
      mine.close();
    }`;
}
