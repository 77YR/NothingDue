import type { AssignmentFields } from '../types';
import { asId, text } from './page-data';
import { PageRejected, type PageReader } from './reader';

type Env = Record<string, unknown>;

/** The classic Grades page. The newer one has no #grades_summary table and is rejected. */
export const gradesReader: PageReader = {
  page: 'grades',
  path: /^\/courses\/(\d+)\/grades(?:\/\d+)?\/?$/,
  read({ doc, env, userId, courseId }) {
    if (!courseId) throw new PageRejected();
    if (asId(env.student_id) !== userId) throw new PageRejected('not-own-grades');
    return { page: 'grades', userId, courseId, gradingPeriodId: gradingPeriod(env), assignments: readAssignments(doc, env) };
  },
};

function readAssignments(doc: Document, env: Env): AssignmentFields[] {
  const table = doc.querySelector('#grades_summary');
  if (!table) throw new PageRejected();
  const dueDates = embeddedDueDates(env);
  // Group and course totals share the prefix but have no numeric id.
  const rows = [...table.querySelectorAll('tr[id^="submission_"]')].filter((r) => asId(assignmentId(r)));
  const assignments = rows.map((row): AssignmentFields => {
    const id = assignmentId(row);
    const title = rowTitle(row);
    const state = text(row.querySelector('.submission_status'));
    const submitted = row.querySelector('td.submitted');
    if (!title || !state || !submitted) throw new PageRejected();
    return {
      id,
      title,
      dueAt: dueDates.get(id),
      status: {
        submitted: text(submitted) !== '',
        state,
        late: !!row.querySelector('.submission-late-pill'),
        missing: !!row.querySelector('.submission-missing-pill'),
        excused: row.classList.contains('excused'),
      },
    };
  });
  // Rows and data that share nothing mean one of them has changed shape.
  if ((rows.length > 0 || dueDates.size > 0) && !assignments.some((a) => dueDates.has(a.id))) throw new PageRejected();
  return assignments;
}

const assignmentId = (row: Element) => row.id.slice('submission_'.length);

function rowTitle(row: Element): string {
  const cell = row.querySelector('th.title')?.cloneNode(true) as Element | undefined;
  cell?.querySelectorAll('.context, button').forEach((e) => e.remove());
  return text(cell);
}

function embeddedDueDates(env: Env): Map<string, string | null> {
  if (!Array.isArray(env.assignment_groups)) throw new PageRejected();
  const dates = new Map<string, string | null>();
  for (const group of env.assignment_groups) {
    if (!Array.isArray(group?.assignments)) throw new PageRejected();
    for (const assignment of group.assignments) {
      const id = asId(assignment?.id);
      if (!id) throw new PageRejected();
      dates.set(id, dueDate(assignment.due_at));
    }
  }
  return dates;
}

/** Canvas gives a time with a zone, such as 2026-12-01T23:59:59-06:00. Stored as UTC. */
function dueDate(value: unknown): string | null {
  if (value === null) return null;
  const time = typeof value === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;
  if (Number.isNaN(time)) throw new PageRejected();
  return new Date(time).toISOString();
}

function gradingPeriod(env: Env): string | null {
  const id = asId(env.current_grading_period_id);
  return id === '0' ? null : id;
}
