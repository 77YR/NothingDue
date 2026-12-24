import { dateTimeText, daysUntil, relativeDay } from '../dates';
import { buildView, type GroupName, type ViewItem } from '../view';
import type { Choice, WidgetProps, WidgetType, WorkspaceData } from './types';

const FINISHED: GroupName[] = ['Done', 'No longer listed in Canvas'];

function Assignments({ data, settings }: WidgetProps) {
  const all = data.canvas ? buildView(data.canvas, data.now).groups : [];
  const { show, course, ahead } = settings;
  const soon = (item: ViewItem) => ahead === 'all' || daysUntil(item.dueAt!, data.now) <= Number(ahead);
  const groups = all
    .filter((g) => show !== 'open' || !FINISHED.includes(g.name))
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => (course === 'all' || i.courseId === course) && (g.name !== 'Upcoming' || soon(i))),
    }))
    .filter((g) => g.items.length > 0);
  if (groups.length === 0) return <p className="detail">{all.length ? 'Nothing to show with these settings.' : 'No assignments read yet.'}</p>;
  return groups.map((group) => (
    <section key={group.name} className={group.name === 'Past due, not submitted' ? 'past-due' : undefined}>
      <h3>{group.name} ({group.items.length})</h3>
      <ul>
        {group.items.map((item) => (
          <li key={item.url}>
            <a href={item.url}>{item.title}</a>
            <span className="detail">
              {[
                item.course, item.dueAt && dateTimeText(item.dueAt),
                item.dueAt && !FINISHED.includes(group.name) && relativeDay(item.dueAt, data.now), item.statusText,
              ].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </section>
  ));
}

function courseChoices({ canvas, now }: WorkspaceData): Choice[] {
  const courses = canvas ? buildView(canvas, now).courses : [];
  return [{ value: 'all', label: 'All courses' }, ...courses.map((c) => ({ value: c.id, label: c.name }))];
}

export const assignments: WidgetType = {
  type: 'assignments',
  name: 'Assignments',
  size: { w: 4, h: 12, minW: 3, minH: 4, maxW: 12, maxH: 30 },
  options: [
    { key: 'course', label: 'Course', choices: courseChoices, default: 'all' },
    {
      key: 'ahead', label: 'Upcoming', default: 'all',
      choices: [
        { value: 'all', label: 'All' }, { value: '7', label: 'Next 7 days' }, { value: '14', label: 'Next 14 days' }, { value: '30', label: 'Next 30 days' },
      ],
    },
    {
      key: 'show', label: 'Show', default: 'all',
      choices: [{ value: 'all', label: 'All assignments' }, { value: 'open', label: 'Unfinished only' }],
    },
  ],
  View: Assignments,
};
