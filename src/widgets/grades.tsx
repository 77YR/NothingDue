import { dateText } from '../dates';
import type { AssignmentRecord, Grade } from '../types';
import { buildView, courseChoices } from '../view';
import { courseStyle } from '../colors';
import type { WidgetProps, WidgetType } from './types';

const number = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

export function gradeText({ score, pointsPossible, hidden, text }: Grade): string | null {
  if (hidden) return 'Not posted yet';
  if (score === null) return text;
  const points = pointsPossible === null ? number(score) : `${number(score)} / ${number(pointsPossible)}`;
  const percent = pointsPossible ? `${number((score / pointsPossible) * 100)}%` : null;
  return [text ? `${text} (${points})` : points, percent].filter(Boolean).join(' · ');
}

function Grades({ data, settings }: WidgetProps) {
  if (!data.canvas) return <p className="detail">No grades read yet.</p>;
  const { assignments } = data.canvas;
  const courses = buildView(data.canvas, data.now).courses.filter((c) => settings.course === 'all' || c.id === settings.course);
  const newestFirst = (a: AssignmentRecord, b: AssignmentRecord) =>
    (b.dueAt ?? '').localeCompare(a.dueAt ?? '') || a.title.localeCompare(b.title);
  return (
    <>
      {courses.map((course) => {
        const own = assignments.filter((a) => a.courseId === course.id && !a.notSeenSince);
        const graded = own.sort(newestFirst).flatMap((a) => {
          const text = a.grade && gradeText(a.grade);
          return text ? [{ ...a, text }] : [];
        });
        // Canvas does not let the student open it yet, so there is nothing to read.
        if (!course.gradesUrl && own.length === 0) return null;
        const unread = own.length === 0 || own.every((a) => a.grade === undefined);
        return (
          <section key={course.id} style={courseStyle(data.canvas, course.id)}>
            <h3 className="course">{course.gradesUrl ? <a href={course.gradesUrl}>{course.name}</a> : course.name}</h3>
            <span className="detail">{course.freshness}</span>
            {graded.length === 0 && (
              <p className="detail">{unread ? "Open this course's Grades page to read its scores." : 'Nothing graded yet.'}</p>
            )}
            <ul>
              {graded.map((a) => (
                <li key={a.key} className="row">
                  <span className="grow">
                    <a href={`${a.origin}/courses/${a.courseId}/assignments/${a.id}`}>{a.title}</a>
                    {a.dueAt && <span className="detail">Due {dateText(a.dueAt)}</span>}
                  </span>
                  <span className="mono">{a.text}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="detail">Course totals are not read. Canvas may drop or weight scores, so see its Grades page for your total.</p>
    </>
  );
}

export const grades: WidgetType = {
  type: 'grades',
  name: 'Grades',
  description: 'Scores by course, newest first.',
  menuOnSettingsPage: true,
  size: { w: 4, h: 4, minW: 3, minH: 2, maxW: 8, maxH: 8 },
  options: [{ key: 'course', label: 'Course', choices: courseChoices, default: 'all' }],
  View: Grades,
};
