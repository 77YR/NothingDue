import { dateText, dateTimeText } from './dates';
import type { AssignmentMark, Priority, Subtask, Task } from './personal-store';
import { groupOf, statusText } from './view';
import type { WorkspaceData } from './widgets/types';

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
}
export interface TaskItem extends Item { kind: 'task'; task: Task }
export interface CanvasItem extends Item { kind: 'canvas'; mark: AssignmentMark; courseId: string; course: string; status: string; url: string }
export type TodoItem = TaskItem | CanvasItem;

export interface TodoSettings { source: string; sort: string }

export function buildTodo({ canvas, personal, now }: WorkspaceData, { source, sort }: TodoSettings): { open: TodoItem[]; finished: TodoItem[] } {
  const items: TodoItem[] = [];
  const isPast = (iso: string | null | undefined) => !!iso && Date.parse(iso) < now.getTime();

  if (source !== 'canvas') {
    for (const task of personal.tasks) {
      const { id, title, dueAt, priority, done, subtasks = [] } = task;
      items.push({
        kind: 'task', task, id, title, dueAt, dueText: dueAt ? dateText(dueAt) : '', priority, subtasks,
        ticked: done, finished: done, overdue: !done && isPast(dueAt),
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
        courseId: a.courseId,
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
  return { open: items.filter((i) => !i.finished), finished: items.filter((i) => i.finished) };
}

const due = (i: Item) => (i.dueAt ? Date.parse(i.dueAt) : Infinity);
const compare = (a: number, b: number) => (a === b ? 0 : a - b);
const rank = (i: Item) => PRIORITIES.findIndex((p) => p.value === i.priority);
