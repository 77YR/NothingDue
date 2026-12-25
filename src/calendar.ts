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

export interface CalendarFilter {
  /** A course id, or 'all'. */
  course?: string;
  /** 'hide' leaves finished items out. */
  finished?: string;
}

function itemsFor(data: WorkspaceData, { course, finished: show }: CalendarFilter): TodoItem[] {
  const { open, finished } = buildTodo(data, { source: 'all', sort: 'due', course });
  return show === 'hide' ? open : [...open, ...finished];
}

function byDay(items: TodoItem[], dayOf: (item: TodoItem) => string | null): Map<string, TodoItem[]> {
  const days = new Map<string, TodoItem[]>();
  for (const item of items) {
    const day = dayOf(item);
    if (day) days.set(day, [...(days.get(day) ?? []), item]);
  }
  return days;
}

const dayOfIso = (iso: string | null | undefined) => (iso ? localDay(new Date(iso)) : null);

/** Everything with a due date, by the student's local day. */
export function itemsByDay(data: WorkspaceData, filter: CalendarFilter = {}): Map<string, TodoItem[]> {
  return byDay(itemsFor(data, filter), (item) => dayOfIso(item.dueAt));
}

/** Unfinished work by the day the student means to finish it, unless that is the day it is due and so already there. */
export function targetsByDay(data: WorkspaceData, filter: CalendarFilter = {}): Map<string, TodoItem[]> {
  return byDay(itemsFor(data, filter), (item) => {
    const day = item.finished ? null : dayOfIso(item.plan.targetAt);
    return day === dayOfIso(item.dueAt) ? null : day;
  });
}
