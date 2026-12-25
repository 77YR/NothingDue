import type { AssignmentFields, AssignmentGroup, Grade } from '../types';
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
  const gradeOf = gradeReader(env);
  const groupOf = groupReader(env);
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
      grade: gradeOf(id, row),
      ...groupOf(id, row),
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

const NUMBER = /^-?[\d.,\s]+%?$/;
const numberOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * Scores come from the data in the page, which "what-if" scores do not change. Canvas leaves a hidden grade out of it.
 * Scores are an extra: anything unexpected leaves the grade unknown and the assignment is still read.
 */
function gradeReader(env: Env): (id: string, row: Element) => Grade | undefined {
  if (!Array.isArray(env.submissions)) return () => undefined;
  const scores = new Map<string | null, unknown>(env.submissions.map((s) => [asId(s?.assignment_id), s?.score]));
  const points = new Map<string | null, unknown>(
    (env.assignment_groups as { assignments: Env[] }[]).flatMap((g) => g.assignments.map((a) => [asId(a.id), a.points_possible] as const)),
  );
  return (id, row) => {
    const cell = row.querySelector('.assignment_score .grade');
    if (!cell) return undefined;
    const hidden = !!cell.querySelector('.icon-off');
    // A letter grade follows the score here, as in "9 (A−)". What-if scores do not change this element.
    const letter = /\(([^()]+)\)$/.exec(text(row.querySelector('.original_score')))?.[1];
    const shown = [...cell.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ').replace(/\s+/g, ' ').trim();
    const whatIf = cell.classList.contains('changed') || text(row.querySelector('.student_entered_score')) !== '';
    return {
      score: hidden ? null : numberOrNull(scores.get(id)),
      pointsPossible: numberOrNull(points.get(id)),
      hidden,
      text: hidden ? null : letter ? letter.slice(0, 100) : whatIf || shown === '' || shown === '-' || shown.length > 100 || NUMBER.test(shown) ? null : shown,
    };
  };
}

const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0);

/** The name is in the row, the weight and drop rules in the page's data. Like scores, they are an extra. */
function groupReader(env: Env): (id: string, row: Element) => Pick<AssignmentFields, 'group' | 'omitted'> {
  const weighted = env.group_weighting_scheme === 'percent';
  const byAssignment = new Map((env.assignment_groups as (Env & { assignments: Env[] })[]).flatMap((group) =>
    group.assignments.map((a) => [asId(a.id), { group, omitted: a.omit_from_final_grade === true }] as const)));
  return (id, row) => {
    const name = text(row.querySelector('th.title .context'));
    const found = byAssignment.get(id);
    if (!found || !name || name.length > 200) return {};
    const rules = (found.group.rules ?? {}) as Env;
    const group: AssignmentGroup = {
      name,
      weight: weighted ? numberOrNull(found.group.group_weight) : null,
      dropLowest: count(rules.drop_lowest),
      dropHighest: count(rules.drop_highest),
      neverDrop: Array.isArray(rules.never_drop) ? rules.never_drop.map(asId).filter((v) => v !== null) : [],
    };
    return { group, omitted: found.omitted };
  };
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
