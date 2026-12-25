import { CanvasLink } from './canvas-link';
import { courseStyle } from '../colors';
import { localDay } from '../dates';
import type { TodoItem } from '../todo';
import { buildToday } from '../today';
import { buildView } from '../view';
import type { Actions, WidgetProps, WidgetType, WorkspaceData } from './types';

/** More overdue work than this is folded away, so that it does not bury today. */
const FOLD = 5;

function Today({ data, settings, actions }: WidgetProps) {
  const days = Number(settings.days);
  const { overdue, today, tomorrow, later, counts } = buildToday(data, days);
  const summary = [
    counts.overdue > 0 && `${counts.overdue} overdue`,
    counts.today > 0 ? `${counts.today} today` : 'Nothing due today',
    counts.tomorrow > 0 && `${counts.tomorrow} tomorrow`,
    counts.later > 0 && `${counts.later} later`,
  ].filter(Boolean).join(' · ');
  const list = (items: TodoItem[]) => (
    <ul>{items.map((item) => <Row key={item.id} item={item} data={data} actions={actions} />)}</ul>
  );
  const group = (name: string, items: TodoItem[], className?: string) => items.length > 0 && (
    <section className={className}>
      <h3>{name} ({items.length})</h3>
      {list(items)}
    </section>
  );
  return (
    <div className="today">
      <p className="today-summary">{summary}</p>
      {overdue.length > FOLD ? (
        <details><summary>Overdue ({overdue.length})</summary>{list(overdue)}</details>
      ) : group('Overdue', overdue, 'past-due')}
      {group('Today', today)}
      {group('Tomorrow', tomorrow)}
      {group(`Next ${days} days`, later)}
      <p className="detail today-age">{freshness(data)}</p>
    </div>
  );
}

function Row({ item, data, actions }: { item: TodoItem; data: WorkspaceData; actions: Actions }) {
  const day = localDay(data.now);
  const planned = item.plan.day === day;
  // Only the student's own records are saved: never the Canvas record.
  const save = (change: { done?: boolean; plan?: TodoItem['plan'] }) => {
    if (item.kind === 'task') actions.put('tasks', { ...item.task, ...change });
    else actions.put('marks', { ...item.mark, ...change });
  };
  const due = item.dueAt ? `Due ${when(item.dueAt, data.now)}`
    : item.kind === 'task' ? '' : item.dueAt === null ? 'No due date' : 'Due date unknown';
  const detail = [item.course, item.plan.targetAt && `Target ${when(item.plan.targetAt, data.now)}`, due].filter(Boolean).join(' · ');
  return (
    <li className="row" style={item.courseId ? courseStyle(data.canvas, item.courseId) : undefined}>
      <input type="checkbox" aria-label={`Done: ${item.title}`} checked={item.ticked} onChange={(e) => save({ done: e.target.checked })} />
      <span className="grow">
        {item.kind === 'canvas' ? <CanvasLink href={item.url}>{item.title}</CanvasLink> : item.title}
        {detail && <span className="detail">{item.courseId && <span className="today-dot" aria-hidden="true" />}{detail}</span>}
      </span>
      <button
        type="button" className="quiet" aria-label={planned ? `Remove ${item.title} from today` : `Plan ${item.title} for today`}
        onClick={() => save({ plan: { ...item.plan, day: planned ? null : day } })}
      >
        {planned ? 'Not today' : 'Plan today'}
      </button>
    </li>
  );
}

/** Such as "11:59 PM" for today, otherwise "Jan 5, 11:59 PM", with the year when it is another one. */
function when(iso: string, now: Date): string {
  const date = new Date(iso);
  const time = { hour: 'numeric', minute: '2-digit' } as const;
  if (localDay(date) === localDay(now)) return date.toLocaleTimeString(undefined, time);
  const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', year, ...time });
}

/** How old the Canvas data behind the lists is: that of the current course read longest ago. */
function freshness({ canvas, now }: WorkspaceData): string {
  const nothing = 'No Canvas Grades pages have been read yet.';
  if (!canvas) return nothing;
  const lastRead = new Map<string, string>();
  for (const s of canvas.syncs) {
    if (s.page === 'grades' && s.courseId && s.lastSuccessAt && s.lastSuccessAt > (lastRead.get(s.courseId) ?? '')) {
      lastRead.set(s.courseId, s.lastSuccessAt);
    }
  }
  const listed = new Set(canvas.courses.map((c) => c.id));
  const ids = [
    ...canvas.courses.filter((c) => c.enrollment === 'current' && c.canOpen && !c.notSeenSince).map((c) => c.id),
    ...[...lastRead.keys()].filter((id) => !listed.has(id)),
  ];
  const read = ids.filter((id) => lastRead.has(id)).sort((a, b) => lastRead.get(a)!.localeCompare(lastRead.get(b)!));
  if (read.length === 0) return nothing;
  const age = buildView(canvas, now).courses.find((c) => c.id === read[0])?.freshness.replace(/^Read /, '');
  const unread = ids.length - read.length;
  return [
    `Oldest Canvas Grades read: ${age ?? 'unknown'}.`,
    unread > 0 && `${unread} ${unread === 1 ? 'course has' : 'courses have'} never been read.`,
    'Only work from Grades pages that have been read is listed.',
  ].filter(Boolean).join(' ');
}

export const today: WidgetType = {
  type: 'today',
  name: 'Today',
  description: 'What is overdue, due today, tomorrow and in the next week.',
  size: { w: 4, h: 4, minW: 3, minH: 2, maxW: 12, maxH: 8 },
  options: [
    {
      key: 'days', label: 'Look ahead', default: '7',
      choices: [{ value: '3', label: '3 days' }, { value: '7', label: '7 days' }, { value: '14', label: '14 days' }],
    },
  ],
  View: Today,
};
