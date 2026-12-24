import { localDay } from './dates';
import { buildTodo, type TodoItem } from './todo';
import type { WorkspaceData } from './widgets/types';

/** The weeks that cover a month, as local days (YYYY-MM-DD). `weekStart` is 0 for Sunday, 1 for Monday. */
export function monthWeeks(year: number, month: number, weekStart: number): string[][] {
  const lead = (new Date(year, month, 1).getDay() - weekStart + 7) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: Math.ceil((lead + days) / 7) }, (_, week) =>
    // Built from day numbers, not by adding hours, so daylight saving changes cannot repeat or skip a day.
    Array.from({ length: 7 }, (_, i) => localDay(new Date(year, month, 1 - lead + week * 7 + i))));
}

/** Whole weeks from the one that contains `day`. */
export function weeksFrom(day: string, count: number, weekStart: number): string[][] {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const lead = (new Date(y, m - 1, d).getDay() - weekStart + 7) % 7;
  return Array.from({ length: count }, (_, week) =>
    Array.from({ length: 7 }, (_, i) => localDay(new Date(y, m - 1, d - lead + week * 7 + i))));
}

/** Everything with a due date, by the student's local day. */
export function itemsByDay(data: WorkspaceData): Map<string, TodoItem[]> {
  const { open, finished } = buildTodo(data, { source: 'all', sort: 'due' });
  const days = new Map<string, TodoItem[]>();
  for (const item of [...open, ...finished]) {
    if (!item.dueAt) continue;
    const day = localDay(new Date(item.dueAt));
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  return days;
}
