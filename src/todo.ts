import { dateText, dateTimeText } from './dates';
import type { AssignmentMark, Plan, Priority, Subtask, Task } from './personal-store';
import { courseChoices, groupOf, statusText } from './view';
import type { Choice, WorkspaceData } from './widgets/types';

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }, { value: 'none', label: 'No priority' },
];

interface Item {
  id: string;
  title: string;
  dueAt: string | null | undefined;
  dueText: string;
  priority: Priority;
  /** The student's own tick. */
  ticked: boolean;
  /** Ticked, or done according to Canvas. */
  finished: boolean;
  overdue: boolean;
  subtasks: Subtask[];
  plan: Plan;
  /** The `key` of its CourseRecord, if it has one. */
  courseKey: string | null;
  /** Null for a task without a course. */
  courseId: string | null;
  course: string | null;
}
export interface TaskItem extends Item { kind: 'task'; task: Task }
export interface CanvasItem extends Item { kind: 'canvas'; mark: AssignmentMark; courseId: string; course: string; status: string; url: string }
export type TodoItem = TaskItem | CanvasItem;

export interface TodoSettings {
  source: string;
  sort: string;
  /** A course id, 'none' for tasks without a course, or 'all', which is also the default. */
  course?: string;
}

export const todoCourseChoices = (data: WorkspaceData): Choice[] => [...courseChoices(data), { value: 'none', label: 'No course' }];

/** The `key` of the course with this id, as tasks save it. Null for 'all' and 'none'. */
export function courseKeyOf({ canvas }: WorkspaceData, course = 'all'): string | null {
  return canvas && course !== 'all' && course !== 'none' ? [canvas.origin, canvas.userId, course].join('|') : null;
}

export function buildTodo(data: WorkspaceData, { source, sort, course = 'all' }: TodoSettings): { open: TodoItem[]; finished: TodoItem[] } {
  const { canvas, allCanvas, personal, now } = data;
  const items: TodoItem[] = [];
  const courses = new Map(allCanvas?.courses.map((c) => [c.key, c]));
  const isPast = (iso: string | null | undefined) => !!iso && Date.parse(iso) < now.getTime();

  if (source !== 'canvas') {
    for (const task of personal.tasks) {
      const { id, title, dueAt, priority, done, subtasks = [] } = task;
      items.push({
        kind: 'task', task, id, title, dueAt, dueText: dueAt ? dateText(dueAt) : '', priority, subtasks,
        ticked: done, finished: done, overdue: !done && isPast(dueAt),
        plan: task.plan ?? {}, courseKey: task.courseKey ?? null,
        courseId: courses.get(task.courseKey ?? '')?.id ?? null, course: courses.get(task.courseKey ?? '')?.name ?? null,
      });
    }
  }
  if (source !== 'personal' && canvas) {
    const marks = new Map(personal.marks.map((m) => [m.key, m]));
    const names = new Map(canvas.courses.map((c) => [c.id, c.name]));
    for (const a of canvas.assignments) {
      const saved = marks.get(a.key);
      // Canvas stopped listing it. Show it only if the student has put something of their own on it.
      if (a.notSeenSince && !saved) continue;
      const mark = saved ?? { key: a.key, done: false, priority: 'none' };
      const finished = mark.done || groupOf({ ...a, notSeenSince: null }, now) === 'Done';
      items.push({
        kind: 'canvas', mark, id: a.key, title: a.title, dueAt: a.dueAt,
        dueText: a.dueAt ? dateTimeText(a.dueAt) : a.dueAt === undefined ? 'Due date unknown' : '',
        priority: mark.priority, subtasks: mark.subtasks ?? [],
        ticked: mark.done, finished, overdue: !finished && isPast(a.dueAt),
        plan: mark.plan ?? {}, courseKey: [a.origin, a.userId, a.courseId].join('|'), courseId: a.courseId,
        course: names.get(a.courseId) ?? `Course ${a.courseId}`,
        status: a.notSeenSince ? 'No longer listed in Canvas' : `${statusText(a.status)} in Canvas`,
        url: `${a.origin}/courses/${a.courseId}/assignments/${a.id}`,
      });
    }
  }

  const byDue = (a: Item, b: Item) => compare(due(a), due(b));
  const byPriority = (a: Item, b: Item) => rank(a) - rank(b);
  const [first, second] = sort === 'priority' ? [byPriority, byDue] : [byDue, byPriority];
  items.sort((a, b) => first(a, b) || second(a, b) || a.title.localeCompare(b.title));
  const key = courseKeyOf(data, course);
  const shown = course === 'all' ? items : items.filter((i) => i.courseKey === key);
  return { open: shown.filter((i) => !i.finished), finished: shown.filter((i) => i.finished) };
}

const due = (i: Item) => (i.dueAt ? Date.parse(i.dueAt) : Infinity);
const compare = (a: number, b: number) => (a === b ? 0 : a - b);
const rank = (i: Item) => PRIORITIES.findIndex((p) => p.value === i.priority);
