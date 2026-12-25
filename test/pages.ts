import { JSDOM } from 'jsdom';

/** Mock pages that follow the markup of the live Courses and classic Grades pages (checked December 2026). All data is made up. */
export const ORIGIN = 'https://school.example';

interface MockAssignment {
  id: string;
  title: string;
  dueAt?: string | null;
  submitted?: string;
  state?: string;
  pill?: 'late' | 'missing';
  excused?: boolean;
  inData?: boolean;
  score?: number;
  points?: number;
  /** Shown after the score in the page's hidden original score. */
  letter?: string;
  /** What the score column shows, if not the score. */
  shown?: string;
  hidden?: boolean;
  whatIf?: string;
  group?: string;
  omitted?: boolean;
}

const page = (env: object, body: string) => `<!DOCTYPE html><html><head><script>
    INST = {};
    ENV = ${JSON.stringify(env).replaceAll('</', '<\\/')};
    REMOTES = {};
  </script></head><body>${body}</body></html>`;

export const at = (html: string, path: string): Document => new JSDOM(html, { url: ORIGIN + path }).window.document;

export const courseRow = (id: string, name: string, term: string, link = true, dataId = true) => `<tr class="course-list-table-row">
  <td class="course-list-star-column"><span ${dataId ? `data-course-id="${id}"` : ''}></span></td>
  <th scope="row" class="course-list-course-title-column
     course-list-no-left-border">${link ? `<a href="/courses/${id}" title="${name}">` : ''}
    <span class="name">
      ${name}
    </span>${link ? '</a>' : ''}</th>
  <td class="course-list-nickname-column"></td>
  <td class="course-list-term-column"> ${term} </td></tr>`;

export const coursesPage = (userId: string | null = '7') =>
  page(
    { current_user_id: userId },
    `<table id="my_courses_table" class="course-list-table"><tbody>
      ${courseRow('101', 'Biology &amp; Lab', 'Spring 2027')}
      ${courseRow('102', 'History', 'Spring 2027')}
    </tbody></table>
    <table id="future_enrollments_table" class="course-list-table"><tbody>
      ${courseRow('103', 'Chemistry', 'Summer 2027', false)}
      ${courseRow('102', 'History', 'Spring 2027', false)}
    </tbody></table>
    <table id="past_enrollments_table" class="course-list-table"><tbody>${courseRow('50', 'Old', 'Fall 2025')}</tbody></table>`,
  );

export const defaults: MockAssignment[] = [
  { id: '11', title: 'Essay', dueAt: '2027-01-05T23:59:59-06:00', state: 'unsubmitted' },
  { id: '12', title: 'Quiz <b>1</b>', dueAt: null, submitted: 'Dec 20 at 5pm', state: 'graded', pill: 'late' },
  { id: '13', title: 'Lab', dueAt: '2026-12-01T05:59:59Z', state: 'unsubmitted', pill: 'missing' },
  { id: '14', title: 'Reading', dueAt: '2026-12-02T05:59:59Z', state: 'graded', excused: true },
];

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

export function gradesPage(
  assignments: MockAssignment[] = defaults,
  opts: { studentId?: string; period?: string | null; table?: boolean; env?: object; groups?: Record<string, object> } = {},
) {
  const { studentId = '7', period, table = true } = opts;
  const rows = assignments.map(
    (a) => `<tr class="student_assignment ${a.excused ? 'excused' : ''}" id="submission_${a.id}">
      <th class="title" scope="row"><a href="/courses/101/assignments/${a.id}/submissions/7">${esc(a.title)}</a>
        <div class="context">${esc(a.group ?? 'Homework')}</div></th>
      <td class="due"> Jan 5 by 11:59pm </td>
      <td class="submitted"> ${a.submitted ?? ''} </td>
      <td class="status">${a.pill ? `<span class="submission-${a.pill}-pill"></span>` : ''}</td>
      <td class="assignment_score"><div class="score_holder"><span class="tooltip">
        <span class="grade ${a.whatIf ? 'changed' : ''}"><span class="tooltip_wrap right"><span class="tooltip_text score_teaser">Click to test a different score</span></span>
          ${a.hidden ? '<i class="icon-off"></i>' : (a.whatIf ?? a.shown ?? (a.letter ? '' : a.score) ?? '-')}
        </span><span>/ ${a.points ?? 10}</span></span>
        <div style="display: none;"><span class="original_score"> ${a.hidden ? '' : [a.score, a.letter && `(${a.letter})`].filter((v) => v !== undefined).join(' ')} </span>
          <span class="student_entered_score"> ${a.whatIf ?? ''} </span>
          <span class="submission_status"> ${a.state ?? 'none'} </span></div></div></td></tr>`,
  );
  return page(
    {
      current_user_id: '7',
      student_id: studentId,
      ...(period === undefined ? {} : { current_grading_period_id: period, grading_periods: [{ id: '3' }] }),
      group_weighting_scheme: opts.groups ? 'percent' : null,
      assignment_groups: [...new Set(assignments.map((a) => a.group ?? 'Homework'))].map((name, i) => ({
        id: String(i + 1),
        rules: {},
        group_weight: 0,
        ...opts.groups?.[name],
        assignments: assignments.filter((a) => a.inData !== false && (a.group ?? 'Homework') === name).map((a) => ({
          id: a.id, due_at: a.dueAt ?? null, points_possible: a.points ?? 10, omit_from_final_grade: a.omitted ?? false,
        })),
      })),
      submissions: [
        { submission_comments: [{ comment: 'private note; }\n</script>' }] },
        // Canvas leaves the score out while the grade is hidden.
        ...assignments.map((a) => ({ assignment_id: a.id, ...(a.hidden ? {} : { score: a.score ?? null }) })),
      ],
      ...opts.env,
    },
    table
      ? `<table id="grades_summary"><tbody>${rows.join('')}
          <tr id="submission_group-1" class="group_total"><th class="title">Homework</th></tr>
          <tr id="submission_final-grade"><th class="title">Total</th></tr></tbody></table>`
      : '<div id="grade-summary-react"></div>',
  );
}
