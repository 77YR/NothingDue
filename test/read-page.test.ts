import { describe, expect, test } from 'vitest';
import { readPage } from '../src/readers';
import { at, courseRow, coursesPage, defaults, gradesPage } from './pages';

const grades = (html: string, path = '/courses/101/grades') => readPage(at(html, path));
const failure = { ok: false, page: 'grades', courseId: '101', userId: '7', reason: 'page-not-recognized' };

describe('Courses page', () => {
  test('reads current, future and past courses once each', () => {
    expect(readPage(at(coursesPage(), '/courses'))).toEqual({
      ok: true,
      read: {
        page: 'courses',
        userId: '7',
        courses: [
          { id: '101', name: 'Biology & Lab', term: 'Spring 2027', enrollment: 'current', canOpen: true },
          { id: '102', name: 'History', term: 'Spring 2027', enrollment: 'current', canOpen: true },
          { id: '103', name: 'Chemistry', term: 'Summer 2027', enrollment: 'future', canOpen: false },
          { id: '50', name: 'Old', term: 'Fall 2025', enrollment: 'past', canOpen: true },
        ],
      },
    });
  });
  test('rejects a page without any course table', () => {
    expect(readPage(at(coursesPage().replaceAll('_table"', '_x"'), '/courses'))).toMatchObject({
      ok: false, page: 'courses', reason: 'page-not-recognized',
    });
  });
  test('rejects a course row without an id', () => {
    const html = coursesPage().replace('</tbody>', `${courseRow('9', 'No id', 'X', false, false)}</tbody>`);
    expect(readPage(at(html, '/courses'))).toMatchObject({ ok: false, reason: 'page-not-recognized' });
  });
  test('rejects a page that does not identify the user', () => {
    expect(readPage(at(coursesPage(null), '/courses'))).toMatchObject({ ok: false, userId: null });
  });
});

describe('Grades page', () => {
  test('joins visible rows with exact embedded due dates', () => {
    const grade = { score: null, pointsPossible: 10, hidden: false, text: null };
    const group = { name: 'Homework', weight: null, dropLowest: 0, dropHighest: 0, neverDrop: [] };
    const extras = { grade, group, omitted: false };
    const none = { submitted: false, late: false, missing: false, excused: false };
    expect(grades(gradesPage())).toEqual({
      ok: true,
      read: {
        page: 'grades', userId: '7', courseId: '101', gradingPeriodId: null,
        assignments: [
          { id: '11', title: 'Essay', dueAt: '2027-01-06T05:59:59.000Z', status: { ...none, state: 'unsubmitted' }, ...extras },
          { id: '12', title: 'Quiz <b>1</b>', dueAt: null, status: { ...none, state: 'graded', submitted: true, late: true }, ...extras },
          { id: '13', title: 'Lab', dueAt: '2026-12-01T05:59:59.000Z', status: { ...none, state: 'unsubmitted', missing: true }, ...extras },
          { id: '14', title: 'Reading', dueAt: '2026-12-02T05:59:59.000Z', status: { ...none, state: 'graded', excused: true }, ...extras },
        ],
      },
    });
  });
  test('reads group weights and drop rules when the course uses them', () => {
    const list = [{ ...defaults[0]!, group: 'Exams' }, { ...defaults[1]!, omitted: true }];
    const groups = { Exams: { group_weight: 60, rules: { drop_lowest: 1, never_drop: ['11'] } }, Homework: { group_weight: 40, rules: null } };
    expect(grades(gradesPage(list, { groups }))).toMatchObject({ read: { assignments: [
      { group: { name: 'Exams', weight: 60, dropLowest: 1, dropHighest: 0, neverDrop: ['11'] }, omitted: false },
      { group: { name: 'Homework', weight: 40, dropLowest: 0 }, omitted: true },
    ] } });
  });
  test('records which grading period is shown', () => {
    expect(grades(gradesPage(defaults, { period: '3' }))).toMatchObject({ read: { gradingPeriodId: '3' } });
  });
  test('treats period 0 as the whole course', () => {
    expect(grades(gradesPage(defaults, { period: '0' }))).toMatchObject({ read: { gradingPeriodId: null } });
  });
  test('leaves a due date unknown when the page data omits the assignment', () => {
    const r = grades(gradesPage([defaults[0]!, { ...defaults[1]!, inData: false }]));
    expect(r).toMatchObject({ ok: true, read: { assignments: [{ id: '11' }, { id: '12', dueAt: undefined }] } });
  });
  test('accepts a course with no assignments', () => {
    expect(grades(gradesPage([]))).toMatchObject({ ok: true, read: { assignments: [] } });
  });
  test("refuses another student's grades", () => {
    expect(grades(gradesPage(defaults, { studentId: '8' }))).toEqual({ ...failure, reason: 'not-own-grades' });
  });
  test.each([
    ['the newer Grades page', gradesPage(defaults, { table: false })],
    ['missing embedded assignments', gradesPage(defaults, { env: { assignment_groups: undefined } })],
    ['no rows despite embedded assignments', gradesPage().replace(/id="submission_\d+"/g, '')],
    ['a row without a title', gradesPage().replace('class="title"', 'class="x"')],
    ['a row without a status', gradesPage().replace('class="submission_status"', 'class="x"')],
    ['a due date without a time zone', gradesPage([{ ...defaults[0]!, dueAt: '2027-01-05T23:59:59' }])],
    ['an invalid due date', gradesPage([{ ...defaults[0]!, dueAt: 'soon' }])],
  ])('rejects the whole page for %s', (_name, html) => {
    expect(grades(html)).toEqual(failure);
  });
  test('rejects a page with no embedded data', () => {
    expect(grades('<table id="grades_summary"></table>')).toEqual({ ...failure, userId: null });
  });
});

describe('grades', () => {
  const read = (over: object, opts = {}) => {
    const r = grades(gradesPage([{ ...defaults[0]!, state: 'graded', ...over }], opts));
    return r?.ok && r.read.page === 'grades' ? r.read.assignments[0]!.grade : r;
  };
  const plain = { score: null, pointsPossible: 10, hidden: false, text: null };
  test.each([
    ['a score', { score: 8.5 }, { score: 8.5 }],
    ['a zero', { score: 0 }, { score: 0 }],
    ['no score, which is not zero', {}, {}],
    ['a hidden grade', { hidden: true, score: 9 }, { hidden: true }],
    ['a letter grade', { score: 9, letter: 'A−' }, { score: 9, text: 'A−' }],
    ['a letter grade while a what-if score is shown', { score: 9, letter: 'A−', whatIf: '1' }, { score: 9, text: 'A−' }],
    ['a word in place of the score', { score: 10, shown: 'Complete' }, { score: 10, text: 'Complete' }],
    ['a percentage as the score behind it', { score: 9, shown: '90%' }, { score: 9 }],
    ['the real score when a what-if score is shown', { score: 6, whatIf: '10' }, { score: 6 }],
    ['an excused assignment', { excused: true, shown: 'Excused' }, { text: 'Excused' }],
  ])('reads %s', (_n, page, expected) => {
    expect(read(page)).toEqual({ ...plain, ...expected });
  });
  test('leaves the grade unknown, and still reads the assignment, when the page has no score data', () => {
    expect(grades(gradesPage(defaults, { env: { submissions: undefined } }))).toMatchObject({ ok: true, read: { assignments: [{ id: '11', grade: undefined }, {}, {}, {}] } });
  });
  test('leaves a score out when it is not a number', () => {
    expect(read({}, { env: { submissions: [{ assignment_id: '11', score: '9' }] } })).toEqual(plain);
  });
});

test('ignores other Canvas pages', () => {
  expect(readPage(at(gradesPage(), '/courses/101/assignments'))).toBeNull();
});
