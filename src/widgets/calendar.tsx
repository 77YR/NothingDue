import { useState } from 'react';
import { CanvasLink } from './canvas-link';
import { itemsByDay, monthWeeks, targetsByDay, weeksFrom } from '../calendar';
import { courseStyle } from '../colors';
import { dateText, localDay } from '../dates';
import type { TodoItem } from '../todo';
import { courseChoices } from '../view';
import { Segments } from './segments';
import type { Choice, WidgetProps, WidgetType } from './types';

const VIEWS: Choice[] = [{ value: '2weeks', label: '2 weeks' }, { value: 'month', label: 'Month' }];
const longDay = (day: string) => new Date(`${day}T12:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

function Calendar({ data, settings, onSetting }: WidgetProps) {
  const today = localDay(data.now);
  const [picked, setPicked] = useState<string | null>(null);
  // The day whose weeks or month are shown. Until the student goes elsewhere, an open page moves on to the new day by itself.
  const [anchor, setAnchor] = useState<string | null>(null);
  const day = picked ?? today;
  const month = settings.view === 'month';
  const [year, number, date] = (anchor ?? today).split('-').map(Number) as [number, number, number];
  const items = itemsByDay(data, settings);
  const targets = targetsByDay(data, settings);
  const weekStart = settings.weekStart === 'monday' ? 1 : 0;
  const weeks = month ? monthWeeks(year, number - 1, weekStart) : weeksFrom(anchor ?? today, 2, weekStart);
  const inCell = month ? 3 : 5;
  const inMonth = (d: string) => !month || Number(d.split('-')[1]) === number;
  const move = (by: number) => setAnchor(localDay(month ? new Date(year, number - 1 + by, 1) : new Date(year, number - 1, date + by * 14)));
  const short = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const title = month
    ? new Date(year, number - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    : `${short(weeks[0]![0]!)} – ${short(weeks[1]![6]!)}`;

  return (
    <>
      <div className="row calendar-bar">
        <h3 className="grow" aria-live="polite">{title}</h3>
        <Segments label="View" value={settings.view!} choices={VIEWS} onChange={(value) => onSetting('view', value)} />
        <span className="segments">
          <button type="button" aria-label="Previous" onClick={() => move(-1)}>‹</button>
          <button type="button" onClick={() => { setAnchor(null); setPicked(null); }}>Today</button>
          <button type="button" aria-label="Next" onClick={() => move(1)}>›</button>
        </span>
      </div>
      <div className="month-scroll">
      <table className={month ? 'month' : 'month two-weeks'}>
        <thead>
          <tr>{weeks[0]!.map((d) => <th key={d} scope="col">{new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'short' })}</th>)}</tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                const due = items.get(d) ?? [];
                const aimed = targets.get(d) ?? [];
                const entries = [...due.map((item) => ({ item, target: false })), ...aimed.map((item) => ({ item, target: true }))];
                const count = aimed.length > 0 ? `, ${aimed.length} ${aimed.length === 1 ? 'target' : 'targets'}` : '';
                return (
                  <td key={d} className={inMonth(d) ? undefined : 'outside'}>
                    <button
                      type="button" aria-pressed={d === day} aria-current={d === today ? 'date' : undefined}
                      aria-label={`${longDay(d)}, ${due.length} due${count}`} onClick={() => setPicked(d)}
                    >
                      <span className="number">{Number(d.slice(-2))}</span>
                      {entries.slice(0, inCell).map(({ item, target }) => (target ? (
                        <span key={`target:${item.id}`} className="entry target">Target: {item.title}</span>
                      ) : (
                        <span
                          key={item.id} className={`entry ${item.kind}${item.finished ? ' finished' : ''}`}
                          style={item.kind === 'canvas' ? courseStyle(data.canvas, item.courseId) : undefined}
                        >
                          {item.title}
                        </span>
                      )))}
                      {entries.length > inCell && <span className="more">+{entries.length - inCell} more</span>}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <Day day={day} items={items.get(day) ?? []} targets={targets.get(day) ?? []} hidden={settings.finished === 'hide'} />
    </>
  );
}

const titleOf = (item: TodoItem) => (item.kind === 'canvas' ? <CanvasLink href={item.url}>{item.title}</CanvasLink> : item.title);
const dueOf = ({ dueAt }: TodoItem) => (dueAt ? `due ${dateText(dueAt)}` : dueAt === null ? 'no due date' : 'due date unknown');

function Day({ day, items, targets, hidden }: { day: string; items: TodoItem[]; targets: TodoItem[]; hidden: boolean }) {
  return (
    <section className="day">
      <h3>{longDay(day)}</h3>
      {items.length + targets.length === 0 && <p className="detail">{hidden ? 'Nothing unfinished due.' : 'Nothing due.'}</p>}
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            {titleOf(item)}
            <span className="detail">
              {[
                item.kind === 'canvas' ? item.course : 'My task',
                item.kind === 'canvas' && new Date(item.dueAt!).toLocaleTimeString(undefined, { timeStyle: 'short' }),
                item.finished ? 'Finished' : item.overdue && 'Overdue',
              ].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
        {targets.map((item) => (
          <li key={`target:${item.id}`}>
            Target: {titleOf(item)}
            <span className="detail">Your target · {dueOf(item)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export const calendar: WidgetType = {
  type: 'calendar',
  name: 'Calendar',
  description: 'Deadlines and your dated tasks, by two weeks or month.',
  size: { w: 8, h: 4, minW: 4, minH: 4, maxW: 12, maxH: 8 },
  options: [
    { key: 'view', label: 'View', default: '2weeks', choices: VIEWS, inWidget: true },
    {
      key: 'weekStart', label: 'Week starts on', default: 'sunday',
      choices: [{ value: 'sunday', label: 'Sunday' }, { value: 'monday', label: 'Monday' }],
    },
    { key: 'course', label: 'Course', default: 'all', choices: courseChoices },
    { key: 'finished', label: 'Finished items', default: 'show', choices: [{ value: 'show', label: 'Show' }, { value: 'hide', label: 'Hide' }] },
  ],
  View: Calendar,
};
