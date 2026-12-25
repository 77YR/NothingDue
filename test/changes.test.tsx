// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest';
import { covers, findChanges } from '../src/changes';
import { loadLatestUser, openStore, type CachedData } from '../src/store';
import type { AssignmentRecord, ChangeRecord, Grade } from '../src/types';
import { gradesPages } from '../src/widgets/refresh';
import { assignment, click, main, openWidget, personal, readCourses, readGrades, savePersonal, until } from './app';

const O = 'https://school.example';
const grade = (score: number | null, over: Partial<Grade> = {}): Grade => ({ score, pointsPossible: 20, hidden: false, text: null, ...over });
const record = (over: Partial<AssignmentRecord> = {}): AssignmentRecord => ({
  ...assignment('1', 'Lab', null), key: `${O}|7|101|1`, origin: O, userId: '7', courseId: '101', gradingPeriodId: null,
  readAt: '', notSeenSince: null, ...over,
});
const compare = (old: Partial<AssignmentRecord>, now: Partial<AssignmentRecord>) =>
  findChanges([record(old)], [record(now)], true, 'T').map((c) => [c.kind, c.before, c.after]);

describe('comparing two reads', () => {
  test('due dates are compared as instants, and unknown ones are left alone', () => {
    const a = '2027-01-05T12:00:00.000Z', b = '2027-01-08T12:00:00.000Z';
    expect(compare({ dueAt: a }, { dueAt: b })).toEqual([['due', a, b]]);
    expect(compare({ dueAt: a }, { dueAt: null })).toEqual([['due', a, null]]);
    expect(compare({ dueAt: null }, { dueAt: a })).toEqual([['due', null, a]]);
    expect(compare({ dueAt: a }, { dueAt: '2027-01-05T07:00:00-05:00' })).toEqual([]);
    expect(compare({ dueAt: undefined }, { dueAt: a })).toEqual([]);
    expect(compare({ dueAt: a }, { dueAt: undefined })).toEqual([]);
  });
  test('grades', () => {
    expect(compare({ grade: grade(null) }, { grade: grade(18) })).toEqual([['grade', null, '18 / 20']]);
    expect(compare({ grade: grade(15) }, { grade: grade(18) })).toEqual([['grade', '15 / 20', '18 / 20']]);
    expect(compare({ grade: grade(null, { hidden: true }) }, { grade: grade(18) })).toEqual([['grade', null, '18 / 20']]);
    expect(compare({ grade: grade(null) }, { grade: grade(null, { text: 'B' }) })).toEqual([['grade', null, 'B']]);
  });
  test('no grade change when it is hidden, gone, unknown before, or only the points possible differ', () => {
    expect(compare({ grade: grade(18) }, { grade: grade(18, { hidden: true }) })).toEqual([]);
    expect(compare({ grade: grade(18) }, { grade: grade(null) })).toEqual([]);
    expect(compare({ grade: undefined }, { grade: grade(18) })).toEqual([]);
    expect(compare({ grade: grade(18) }, { grade: undefined })).toEqual([]);
    expect(compare({ grade: grade(18) }, { grade: grade(18, { pointsPossible: 25 }) })).toEqual([]);
  });
  test('which reads can tell what is new', () => {
    expect([covers([null], '2'), covers(['2'], '2'), covers(['2'], '3'), covers(['2'], null), covers([], null)])
      .toEqual([true, true, false, false, false]);
  });
});

const data = async (): Promise<CachedData> => {
  const db = await openStore();
  try {
    return (await loadLatestUser(db))!;
  } finally {
    db.close();
  }
};
const at = (day: string) => vi.setSystemTime(new Date(`${day}T12:00:00`));
const text = () => main.querySelector('.widget-body')!.textContent!;
const due = (day: number) => new Date(2027, 0, day, 12).toISOString();
const freeze = () => vi.useFakeTimers({ toFake: ['Date'] });

describe('the widget', () => {
  test('explains how changes appear before there are any', async () => {
    await readGrades('1', assignment('1', 'Lab'));
    await openWidget('changes');
    expect(text()).toContain('Changes appear here after you open a course\'s Grades page a second time.');
  });

  test('keeps changes unseen until the button is used, then puts them under Earlier', async () => {
    freeze();
    at('2026-12-20');
    await readCourses('Basket Weaving');
    await readGrades('1', assignment('1', 'Lab', due(5)));
    at('2026-12-22');
    await readGrades('1', assignment('1', 'Lab', due(6)));
    at('2026-12-24');
    await readGrades('1', { ...assignment('1', 'Lab two', due(8)) }, assignment('2', 'Essay'));
    await openWidget('changes');

    expect(text()).toContain('New since you last looked');
    expect(text()).toContain('Due date moved from Jan 5, 2027 to Jan 8, 2027');
    expect(text().match(/Due date moved/g)).toHaveLength(1);
    expect(text()).toContain('New assignment');
    expect(text()).toContain('Basket Weaving');
    expect(text()).toContain('Seen today');
    const link = [...main.querySelectorAll<HTMLAnchorElement>('.widget-body a')].find((a) => a.textContent === 'Lab two')!;
    expect(link.href).toBe(`${O}/courses/1/assignments/1`);
    expect((await personal()).seen).toEqual([]);

    await click('Mark all as seen');
    await until(async () => expect((await personal()).seen).toEqual([{ id: 'changes', at: (await data()).changes.at(-1)!.at }]));
    expect(text()).toContain('Nothing new since you last looked.');
    const earlier = main.querySelector<HTMLDetailsElement>('.widget-body details')!;
    expect(earlier.open).toBe(false);
    expect(earlier.textContent).toContain('New assignment');
  });

  test('shows only what came after the last look as new', async () => {
    freeze();
    at('2026-12-20');
    await readGrades('1', assignment('1', 'Lab', due(5)));
    at('2026-12-21');
    await readGrades('1', assignment('1', 'Lab', null));
    await savePersonal('seen', { id: 'changes', at: (await data()).changes[0]!.at });
    at('2026-12-24');
    await readGrades('1', { ...assignment('1', 'Lab', null), grade: grade(null) });
    await readGrades('1', { ...assignment('1', 'Lab', due(9)), grade: grade(null) });
    await openWidget('changes');
    expect(text().split('Earlier')[0]).toContain('Due date added: Jan 9, 2027');
    expect(main.querySelector('.widget-body details')!.textContent).toContain('Due date removed');
  });

  test('leaves out hidden courses', async () => {
    await readCourses('Basket Weaving', 'Cloud Watching');
    await readGrades('1', assignment('1', 'Reeds'));
    await readGrades('2', assignment('3', 'Cumulus'));
    await readGrades('1', assignment('1', 'Reeds'), assignment('2', 'Willow'));
    await readGrades('2', assignment('3', 'Cumulus'), assignment('4', 'Nimbus'));
    await savePersonal('coursePrefs', { key: `${O}|7|2`, nickname: '', hidden: true, color: null, info: '' });
    await openWidget('changes');
    expect(text()).toContain('Willow');
    expect(text()).not.toContain('Nimbus');
    expect(text()).not.toContain('Cloud Watching');
  });
});

describe('refreshing', () => {
  const course = (id: string, over: object = {}) => ({ id, enrollment: 'current', canOpen: true, notSeenSince: null, ...over });
  const sync = (courseId: string, lastSuccessAt: string | null) => ({ page: 'grades', courseId, lastSuccessAt });
  const canvas = (courses: object[], syncs: object[]) => ({ origin: O, courses, syncs }) as unknown as CachedData;
  const now = new Date('2026-12-24T12:00:00.000Z');
  const page = (id: string) => `${O}/courses/${id}/grades`;

  test('picks current courses that can be opened and were not read for a day', () => {
    const picked = gradesPages(canvas(
      [course('1'), course('2'), course('3'), course('4', { canOpen: false }), course('5', { enrollment: 'past' }), course('6', { notSeenSince: 'x' })],
      [sync('1', '2026-12-24T00:00:00.000Z'), sync('2', '2026-12-23T11:00:00.000Z'), sync('3', null)],
    ), now);
    expect(picked).toEqual({ stale: [page('2'), page('3')], fresh: [page('1')], oldest: '2026-12-23T11:00:00.000Z' });
  });

  test('opens background tabs on a click only', async () => {
    const create = vi.fn();
    vi.stubGlobal('chrome', { tabs: { create } });
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    await readCourses('Basket Weaving', 'Cloud Watching', 'Kite Flying');
    await readGrades('3', assignment('1', 'Kite'));
    await openWidget('changes');
    expect(create).not.toHaveBeenCalled();
    await click('Open 2 out-of-date Grades pages');
    expect(create.mock.calls).toEqual([[{ url: page('1'), active: false }], [{ url: page('2'), active: false }]]);
    expect(fetched).not.toHaveBeenCalled();
  });

  test('uses a new window without the tabs API, in the Courses widget too', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    await readCourses('Basket Weaving');
    await openWidget('courses');
    await click('Open 1 out-of-date Grades page');
    expect(opened.mock.calls).toEqual([[page('1'), '_blank', 'noopener']]);
  });

  test('says when the oldest was read once all are fresh', async () => {
    await readCourses('Basket Weaving');
    await readGrades('1', assignment('1', 'Reeds'));
    await openWidget('courses');
    expect(text()).toContain('The oldest was read');
    expect(text()).not.toContain('out-of-date');
  });
});

test('a change record has the assignment it is about', () => {
  const [made] = findChanges([], [record()], true, '2026-12-24T00:00:00.000Z') as [ChangeRecord];
  expect(made).toMatchObject({ key: `${O}|7|101|1|2026-12-24T00:00:00.000Z|new`, assignmentKey: `${O}|7|101|1`, title: 'Lab' });
});
