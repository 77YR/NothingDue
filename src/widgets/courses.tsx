import { relativeDay } from '../dates';
import { buildView } from '../view';
import type { WidgetProps, WidgetType } from './types';

function Courses({ data }: WidgetProps) {
  const courses = data.canvas ? buildView(data.canvas, data.now).courses : [];
  if (courses.length === 0) return <p className="detail">No courses read yet.</p>;
  return (
    <>
      <ul>
        {courses.map((c) => (
          <li key={c.id}>
            {c.courseUrl ? <a href={c.courseUrl}>{c.name}</a> : c.name}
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
  size: { w: 3, h: 12, minW: 2, minH: 3, maxW: 12, maxH: 30 },
  options: [],
  View: Courses,
};
