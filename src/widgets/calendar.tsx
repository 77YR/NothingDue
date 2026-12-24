import { useState } from 'react';
import { itemsByDay, monthWeeks } from '../calendar';
import { localDay } from '../dates';
import type { TodoItem } from '../todo';
import type { WidgetProps, WidgetType } from './types';

const IN_CELL = 3;
const longDay = (day: string) => new Date(`${day}T12:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

function Calendar({ data, settings }: WidgetProps) {
  const today = localDay(data.now);
  const [picked, setPicked] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  // Until the student goes elsewhere, an open page moves on to the new day by itself.
  const day = picked ?? today;
  const [year, number] = (month ?? today).split('-').map(Number) as [number, number];
  const items = itemsByDay(data);
  const weeks = monthWeeks(year, number - 1, settings.weekStart === 'monday' ? 1 : 0);
  const inMonth = (d: string) => Number(d.split('-')[1]) === number;
  const move = (by: number) => setMonth(localDay(new Date(year, number - 1 + by, 1)));

  return (
    <>
      <div className="row">
        <h3 className="grow" aria-live="polite">
          {new Date(year, number - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </h3>
        <button type="button" aria-label="Previous month" onClick={() => move(-1)}>‹</button>
        <button type="button" onClick={() => { setMonth(null); setPicked(null); }}>Today</button>
        <button type="button" aria-label="Next month" onClick={() => move(1)}>›</button>
      </div>
      <table className="month">
        <thead>
          <tr>{weeks[0]!.map((d) => <th key={d} scope="col">{new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'short' })}</th>)}</tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                const due = items.get(d) ?? [];
                return (
                  <td key={d} className={inMonth(d) ? undefined : 'outside'}>
                    <button
                      type="button" aria-pressed={d === day} aria-current={d === today ? 'date' : undefined}
                      aria-label={`${longDay(d)}, ${due.length} due`} onClick={() => setPicked(d)}
                    >
                      <span className="number">{Number(d.slice(-2))}</span>
                      {due.length > 0 && <span className="count">{due.length} due</span>}
                      {due.slice(0, IN_CELL).map((item) => (
                        <span key={item.id} className={`entry ${item.kind}${item.finished ? ' finished' : ''}`}>{item.title}</span>
                      ))}
                      {due.length > IN_CELL && <span className="entry">+{due.length - IN_CELL} more</span>}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <Day day={day} items={items.get(day) ?? []} />
    </>
  );
}

function Day({ day, items }: { day: string; items: TodoItem[] }) {
  return (
    <section className="day">
      <h3>{longDay(day)}</h3>
      {items.length === 0 && <p className="detail">Nothing due.</p>}
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            {item.kind === 'canvas' ? <a href={item.url}>{item.title}</a> : item.title}
            <span className="detail">
              {[
                item.kind === 'canvas' ? item.course : 'My task',
                item.kind === 'canvas' && new Date(item.dueAt!).toLocaleTimeString(undefined, { timeStyle: 'short' }),
                item.finished ? 'Finished' : item.overdue && 'Overdue',
              ].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export const calendar: WidgetType = {
  type: 'calendar',
  name: 'Calendar',
  size: { w: 7, h: 14, minW: 3, minH: 8, maxW: 12, maxH: 30 },
  options: [
    {
      key: 'weekStart', label: 'Week starts on', default: 'sunday',
      choices: [{ value: 'sunday', label: 'Sunday' }, { value: 'monday', label: 'Monday' }],
    },
  ],
  View: Calendar,
};
