import { CanvasLink } from './canvas-link';
import { dateTimeText, daysUntil, relativeDay } from '../dates';
import { buildView, courseChoices, type GroupName, type ViewItem } from '../view';
import { courseStyle } from '../colors';
import { DateTile } from './date-tile';
import { Segments } from './segments';
import type { Choice, WidgetProps, WidgetType } from './types';

const FINISHED: GroupName[] = ['Done', 'No longer listed in Canvas'];

const SHOW: Choice[] = [{ value: 'all', label: 'All' }, { value: 'open', label: 'Pending' }, { value: 'done', label: 'Completed' }];

function Assignments({ data, settings, onSetting }: WidgetProps) {
  const all = data.canvas ? buildView(data.canvas, data.now).groups : [];
  const { show, course, ahead } = settings;
  if (all.length === 0) return <p className="detail">No assignments read yet.</p>;
  const soon = (item: ViewItem) => ahead === 'all' || daysUntil(item.dueAt!, data.now) <= Number(ahead);
  const groups = all
    .filter((g) => show === 'all' || FINISHED.includes(g.name) === (show === 'done'))
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => (course === 'all' || i.courseId === course) && (g.name !== 'Upcoming' || soon(i))),
    }))
    .filter((g) => g.items.length > 0);
  const list = groups.map((group) => (
    <section key={group.name} className={group.name === 'Past due, not submitted' ? 'past-due' : undefined}>
      <h3>{group.name} ({group.items.length})</h3>
      <ul>
        {group.items.map((item) => (
          <li key={item.url} className="dated" style={courseStyle(data.canvas, item.courseId)}>
            <DateTile iso={item.dueAt} />
            <span className="grow">
            <CanvasLink href={item.url}>{item.title}</CanvasLink>
            <span className="detail">
              {[
                item.course, item.dueAt && dateTimeText(item.dueAt),
                item.dueAt && !FINISHED.includes(group.name) && relativeDay(item.dueAt, data.now), item.statusText,
              ].filter(Boolean).join(' · ')}
            </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  ));
  return (
    <>
      <Segments label="Show" value={show!} choices={SHOW} onChange={(value) => onSetting('show', value)} />
      {list.length > 0 ? list : <p className="detail">Nothing to show with these settings.</p>}
    </>
  );
}

export const assignments: WidgetType = {
  type: 'assignments',
  name: 'Assignments',
  description: 'Canvas assignments by due date.',
  size: { w: 6, h: 4, minW: 3, minH: 2, maxW: 12, maxH: 8 },
  options: [
    { key: 'course', label: 'Course', choices: courseChoices, default: 'all' },
    {
      key: 'ahead', label: 'Upcoming', default: 'all',
      choices: [
        { value: 'all', label: 'All' }, { value: '7', label: 'Next 7 days' }, { value: '14', label: 'Next 14 days' }, { value: '30', label: 'Next 30 days' },
      ],
    },
    { key: 'show', label: 'Show', default: 'all', choices: SHOW, inWidget: true },
  ],
  View: Assignments,
};
