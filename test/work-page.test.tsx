// @vitest-environment jsdom
import { expect, test } from 'vitest';
import type { Task } from '../src/personal-store';
import { click, fill, main, openWork, personal, savePersonal, until } from './app';

const task: Task = { id: 't', title: 'Read chapter', dueAt: null, priority: 'none', done: false, createdAt: '2026-01-01T00:00:00Z', plan: { estimate: 60 } };
const session = (id: string, minutes: number) =>
  ({ id, item: { id: 't', title: 'Read chapter', courseKey: null }, startedAt: new Date().toISOString(), minutes });

test('works with no Canvas data at all', async () => {
  await openWork();
  expect(main.querySelector('h1')!.textContent).toBe('Work');
  expect([...main.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Focus timer', 'Tasks', 'Notes', 'Quick links', 'Focus history']);
  expect(main.querySelector('a[href="newtab.html"]')!.textContent).toBe('Back to workspace');
  expect(main.textContent).toContain('Nothing read from Canvas yet');
  expect(main.querySelector('[role=alert]')).toBeNull();
  await fill('New task', 'Lab report');
  await click('Add');
  await click('Start');
  await until(async () => expect(await personal()).toMatchObject({ tasks: [{ title: 'Lab report' }], timer: [{ run: { kind: 'focus' } }] }));
});
test('shows time by day and by task against the estimate, and deletes one entry on the second click', async () => {
  await savePersonal('tasks', task);
  await savePersonal('sessions', session('a', 25), session('b', 15));
  await openWork();
  const byTask = () => main.querySelector('[aria-label="Time by task"]')!.textContent;
  expect(byTask()).toContain('40 min of about 60 minYour estimate');
  expect(main.querySelector('.numbers tbody tr')!.textContent).toBe('Today40 min');
  const remove = main.querySelector<HTMLButtonElement>('[aria-label=Sessions] button')!.textContent!;
  await click(remove);
  expect((await personal()).sessions).toHaveLength(2);
  await click('Click again to delete');
  await until(async () => expect((await personal()).sessions).toHaveLength(1));
});
