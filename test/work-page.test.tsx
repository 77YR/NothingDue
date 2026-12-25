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
  expect(main.textContent).toContain('Nothing read from Canvas yet');
  expect(main.querySelector('[role=alert]')).toBeNull();
  await fill('New task', 'Lab report');
  await click('Add');
  await click('Start');
  await until(async () => expect(await personal()).toMatchObject({ tasks: [{ title: 'Lab report' }], timer: [{ run: { kind: 'focus' } }] }));
});
test('a part has the same menu as its widget, and keeps what is chosen apart from the workspace', async () => {
  await savePersonal('layouts', { id: 'main', grid: 3, widgets: [{ id: 'todo', type: 'todo', x: 0, y: 0, w: 6, h: 4, settings: { sort: 'priority' } }] });
  await openWork();
  expect(main.querySelector('[aria-label="Tasks options"]')).not.toBeNull();
  await fill('Show', 'all');
  await until(async () => {
    const { layouts } = await personal();
    expect(layouts.find((l) => l.id === 'work')!.widgets).toMatchObject([{ type: 'todo', settings: { source: 'all' } }]);
    expect(layouts.find((l) => l.id === 'main')!.widgets[0]!.settings).toEqual({ sort: 'priority' });
  });
});
test('shows time by day and by task against the estimate, and deletes one entry on the second click', async () => {
  await savePersonal('tasks', task);
  await savePersonal('sessions', session('a', 25), session('b', 15));
  await openWork();
  const byTask = () => main.querySelector('[aria-label="Time by task"]')!.textContent;
  expect(byTask()).toContain('40 min of about 60 minYour estimate');
  expect(main.querySelector('.numbers tbody tr')!.textContent).toBe('Today40 min');
  const remove = main.querySelector<HTMLButtonElement>('[aria-label=Sessions] button')!.ariaLabel ?? main.querySelector('[aria-label=Sessions] button')!.getAttribute('aria-label')!;
  await click(remove);
  expect((await personal()).sessions).toHaveLength(2);
  await click('Click again to delete');
  await until(async () => expect((await personal()).sessions).toHaveLength(1));
});
