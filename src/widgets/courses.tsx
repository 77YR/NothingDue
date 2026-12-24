import { courseStyle } from '../colors';
import { relativeDay } from '../dates';
import { buildView } from '../view';
import type { WidgetProps, WidgetType } from './types';

function Courses({ data, settings }: WidgetProps) {
  const courses = data.canvas ? buildView(data.canvas, data.now).courses : [];
  if (courses.length === 0) return <p className="detail">No courses read yet.</p>;
  return (
    <>
      <ul className={settings.view === 'cards' ? 'cards' : undefined}>
        {courses.map((c) => (
          <li key={c.id} style={courseStyle(data.canvas, c.id)}>
            <strong className="course">{c.courseUrl ? <a href={c.courseUrl}>{c.name}</a> : c.name}</strong>
            {c.next && (
              <span className="detail">Next: <a href={c.next.url}>{c.next.title}</a>, {relativeDay(c.next.dueAt!, data.now)}</span>
            )}
            <span className="detail">
              {[c.freshness, c.partial && 'one grading period only', c.problem].filter(Boolean).join(' · ')}
            </span>
            {c.gradesUrl && (
              <span className="detail"><a href={c.assignmentsUrl!}>Assignments</a> · <a href={c.gradesUrl}>Grades</a></span>
            )}
          </li>
        ))}
      </ul>
      <p className="detail">Open a course's Grades page to refresh it.</p>
    </>
  );
}

export const courses: WidgetType = {
  type: 'courses',
  name: 'Courses',
  description: 'Your courses, their next deadline and links.',
  size: { w: 8, h: 2, minW: 3, minH: 1, maxW: 12, maxH: 4 },
  options: [
    { key: 'view', label: 'Show as', default: 'cards', choices: [{ value: 'cards', label: 'Cards' }, { value: 'list', label: 'List' }] },
  ],
  View: Courses,
};
