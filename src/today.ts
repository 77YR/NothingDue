import { daysUntil, localDay } from './dates';
import { buildTodo, type TodoItem } from './todo';
import type { WorkspaceData } from './widgets/types';

/** The earlier of the student's target and the due date: when the item needs attention. */
function effective({ plan, dueAt }: TodoItem): string | null {
  const times = [plan.targetAt, dueAt].filter((t): t is string => !!t);
  return times.sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
}

/** Unfinished work that needs attention now or within `days` local calendar days. Each item is in one list. */
export function buildToday(data: WorkspaceData, days = 7) {
  const overdue: TodoItem[] = [], today: TodoItem[] = [], tomorrow: TodoItem[] = [], later: TodoItem[] = [];
  const thisDay = localDay(data.now);
  for (const item of buildTodo(data, { source: 'all', sort: 'due' }).open) {
    const when = effective(item);
    const ahead = when === null ? null : daysUntil(when, data.now);
    if (item.overdue) overdue.push(item);
    // A passed target with the real due date still ahead counts as today.
    else if (item.plan.day === thisDay || (ahead !== null && ahead <= 0)) today.push(item);
    else if (ahead === 1) tomorrow.push(item);
    else if (ahead !== null && ahead <= days) later.push(item);
  }
  const time = (i: TodoItem) => Date.parse(effective(i) ?? '') || Number.MAX_SAFE_INTEGER;
  for (const list of [today, tomorrow, later]) list.sort((a, b) => time(a) - time(b));
  const counts = { overdue: overdue.length, today: today.length, tomorrow: tomorrow.length, later: later.length };
  return { overdue, today, tomorrow, later, counts };
}
