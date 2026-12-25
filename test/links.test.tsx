// @vitest-environment jsdom
import { act } from 'react';
import { expect, test } from 'vitest';
import type { QuickLink } from '../src/personal-store';
import { click, fill, main, openWidget, ORIGIN, personal, readCourses, savePersonal, until } from './app';

const key = (id: string) => `${ORIGIN}|7|${id}`;
const link = (id: string, title: string, courseKey: string | null = null, url = `https://${id}.example/`): QuickLink =>
  ({ id, title, url, courseKey, createdAt: `2026-12-01T10:00:0${id.length}.000Z` });
const prefs = (id: string, info: string, hidden = false) => ({ key: key(id), nickname: '', hidden, color: null, info });
const form = () => main.querySelector<HTMLFormElement>('form[aria-label="Add a link"]')!;
const submit = () => act(async () => { form().requestSubmit(); });
const links = async () => (await personal()).links;
const headings = () => [...main.querySelectorAll('.links h3')].map((h) => h.textContent);
const titles = () => [...main.querySelectorAll('.links li a')].map((a) => a.textContent);

test('adds a link, naming it after the host, and opens it in a new tab', async () => {
  await openWidget('links');
  await fill('Link address', 'docs.example.com/page');
  await submit();
  await until(async () => expect(await links()).toMatchObject([{ title: 'docs.example.com', url: 'https://docs.example.com/page', courseKey: null }]));
  const a = main.querySelector('.links li a')!;
  expect([a.getAttribute('target'), a.getAttribute('rel')]).toEqual(['_blank', 'noopener noreferrer']);
  expect(headings()).toEqual(['General']);
});
test('saves nothing for an unsafe address, and says why next to the field', async () => {
  await openWidget('links');
  for (const address of ['javascript:alert(1)', 'data:text/html,hi', '']) {
    await fill('Link address', address);
    await submit();
    expect(main.querySelector('[role=alert]')!.textContent).toContain('Only http and https');
    expect(main.querySelector('[aria-label="Link address"]')!.getAttribute('aria-invalid')).toBe('true');
  }
  expect(await links()).toEqual([]);
});
test('never turns bad saved data into a clickable address', async () => {
  await savePersonal('links', link('a', 'Trap', null, 'javascript:alert(1)'), link('bb', 'Odd', null, 5 as unknown as string));
  await openWidget('links');
  expect(main.querySelectorAll('.links a')).toHaveLength(0);
  expect(main.textContent).toContain('Trap');
  expect(main.textContent).toContain('This address cannot be opened.');
});
test('groups by course with General first, shows course info, and keeps links of unknown courses', async () => {
  await readCourses('Underwater Basketry', 'Applied Daydreaming', 'Secret Seminar', 'Empty Course');
  await savePersonal('links', link('a', 'Lost', `${ORIGIN}|7|99`), link('bb', 'Weave', key('1')), link('ccc', 'Home'), link('dddd', 'Quiet', key('3')));
  await savePersonal('coursePrefs', prefs('2', 'Dr. Nobody, room 4'), prefs('3', '', true));
  await openWidget('links');
  expect(headings()).toEqual(['General', 'Applied Daydreaming', 'Secret Seminar', 'Underwater Basketry', 'Other courses']);
  expect(main.querySelector('.link-info')!.textContent).toBe('Dr. Nobody, room 4');
  expect(titles()).toEqual(['Home', 'Quiet', 'Weave', 'Lost']);
});
test('each course filter shows only its links, and new links start there', async () => {
  await readCourses('Underwater Basketry', 'Applied Daydreaming');
  await savePersonal('links', link('a', 'Home'), link('bb', 'Weave', key('1')), link('ccc', 'Dream', key('2')));
  await openWidget('links', { course: '1' });
  expect(titles()).toEqual(['Weave']);
  await fill('Link address', 'loom.example');
  await submit();
  await until(async () => expect((await links()).find((l) => l.title === 'loom.example')!.courseKey).toBe(key('1')));
});
test('the General filter shows only General links, and All shows everything', async () => {
  await readCourses('Underwater Basketry');
  await savePersonal('links', link('a', 'Home'), link('bb', 'Weave', key('1')));
  await openWidget('links', { course: 'general' });
  expect(titles()).toEqual(['Home']);
});
test('All is the default', async () => {
  await readCourses('Underwater Basketry');
  await savePersonal('links', link('a', 'Home'), link('bb', 'Weave', key('1')));
  await openWidget('links');
  expect(titles()).toEqual(['Home', 'Weave']);
});
test('edits a link, refusing an unsafe address, and deletes on the second click', async () => {
  await savePersonal('links', link('a', 'Home'));
  await openWidget('links');
  await click('Edit Home');
  const edit = () => main.querySelector<HTMLFormElement>('form[aria-label="Edit Home"]')!;
  await fill('Link address', 'javascript:alert(1)');
  await act(async () => { edit().requestSubmit(); });
  expect(edit().textContent).toContain('Only http and https');
  expect((await links())[0]!.url).toBe('https://a.example/');
  await fill('Link address', 'other.example');
  await fill('Link name', 'Library');
  await act(async () => { edit().requestSubmit(); });
  await until(async () => expect(await links()).toMatchObject([{ id: 'a', title: 'Library', url: 'https://other.example/' }]));
  await click('Edit Library');
  await click('Delete link');
  await click('Click again to delete');
  await until(async () => expect(await links()).toEqual([]));
});
