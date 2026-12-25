import { CanvasLink } from './canvas-link';
import { Refresh } from './refresh';
import { courseStyle } from '../colors';
import { relativeDay } from '../dates';
import { buildView } from '../view';
import { Segments } from './segments';
import type { Choice, WidgetProps, WidgetType } from './types';

const VIEWS: Choice[] = [{ value: 'cards', label: 'Cards' }, { value: 'list', label: 'List' }];

function Courses({ data, settings, onSetting }: WidgetProps) {
  const courses = data.canvas ? buildView(data.canvas, data.now).courses : [];
  if (courses.length === 0) return <p className="detail">No courses read yet.</p>;
  return (
    <>
      <Segments label="Show as" value={settings.view!} choices={VIEWS} onChange={(value) => onSetting('view', value)} />
      <ul className={settings.view === 'cards' ? 'cards' : undefined}>
        {courses.map((c) => (
          <li key={c.id} style={courseStyle(data.canvas, c.id)}>
            <strong className="course">{c.courseUrl ? <CanvasLink href={c.courseUrl}>{c.name}</CanvasLink> : c.name}</strong>
            {c.next && (
              <span className="detail">Next: <CanvasLink href={c.next.url}>{c.next.title}</CanvasLink>, {relativeDay(c.next.dueAt!, data.now)}</span>
            )}
            <span className="detail">
              {[c.freshness, c.partial && 'one grading period only', c.problem].filter(Boolean).join(' · ')}
            </span>
            {c.gradesUrl && (
              <span className="detail"><CanvasLink href={c.assignmentsUrl!}>Assignments</CanvasLink> · <CanvasLink href={c.gradesUrl}>Grades</CanvasLink></span>
            )}
          </li>
        ))}
      </ul>
      <Refresh data={data} />
    </>
  );
}

export const courses: WidgetType = {
  type: 'courses',
  name: 'Courses',
  description: 'Your courses, their next deadline and links.',
  size: { w: 8, h: 4, minW: 3, minH: 2, maxW: 12, maxH: 8 },
  options: [
    { key: 'view', label: 'Show as', default: 'cards', inWidget: true, choices: VIEWS },
  ],
  View: Courses,
};
