import { useMemo } from 'react';
import { CanvasLink } from './canvas-link';
import { courseStyle } from '../colors';
import { dateText } from '../dates';
import { gpa, gpaHistory, gradedCourses, gradeOf, type CourseGrade, type GradedCourse } from '../grading';
import type { AssignmentRecord, Grade } from '../types';
import { buildView, courseChoices } from '../view';
import { LineChart, type Point } from './line-chart';
import type { WidgetProps, WidgetType } from './types';

const number = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
const percentText = (n: number) => `${number(n)}%`;

export function gradeText({ score, pointsPossible, hidden, text }: Grade): string | null {
  if (hidden) return 'Not posted yet';
  if (score === null) return text;
  const points = pointsPossible === null ? number(score) : `${number(score)} / ${number(pointsPossible)}`;
  const percent = pointsPossible ? percentText((score / pointsPossible) * 100) : null;
  return [text ? `${text} (${points})` : points, percent].filter(Boolean).join(' · ');
}

export const estimateText = ({ percent, letter }: CourseGrade) =>
  percent === null ? 'No estimate yet' : [percentText(percent), letter].filter(Boolean).join(' · ');

function Grades({ data, settings }: WidgetProps) {
  const { canvas, personal, now } = data;
  const all = useMemo(() => gradedCourses(canvas, personal, now), [canvas, personal, now]);
  if (!canvas) return <p className="detail">No grades read yet.</p>;
  if (settings.view === 'gpa') return <Gpa data={data} courses={all} />;

  const pages = new Map(buildView(canvas, now).courses.map((c) => [c.id, c]));
  return (
    <>
      {all.filter((c) => settings.course === 'all' || c.id === settings.course).map((course) => {
        const { gradesUrl, freshness } = pages.get(course.id)!;
        const own = course.assignments;
        // Canvas does not let the student open it yet, so there is nothing to read.
        if (!gradesUrl && own.length === 0) return null;
        const unread = own.length === 0 || own.every((a) => a.grade === undefined);
        const graded = own.some((a) => a.grade && gradeText(a.grade));
        const grade = gradeOf(course);
        return (
          <section key={course.id} style={courseStyle(canvas, course.id)}>
            <h3 className="course">{gradesUrl ? <CanvasLink href={gradesUrl}>{course.name}</CanvasLink> : course.name}</h3>
            {grade.percent !== null && <span className="estimate">Estimate <span className="mono">{estimateText(grade)}</span></span>}
            <span className="detail">{freshness}</span>
            {!graded ? <p className="detail">{unread ? "Open this course's Grades page to read its scores." : 'Nothing graded yet.'}</p>
              : settings.view === 'graph' ? <CourseGraph course={course} />
              : <CourseList assignments={own} />}
          </section>
        );
      })}
      <p className="detail">
        Estimates use graded work and the weights and cutoffs in Settings. Your instructor's total can differ.
      </p>
    </>
  );
}

const newestFirst = (a: AssignmentRecord, b: AssignmentRecord) =>
  (b.dueAt ?? '').localeCompare(a.dueAt ?? '') || a.title.localeCompare(b.title);

function CourseList({ assignments }: { assignments: AssignmentRecord[] }) {
  return (
    <ul>
      {[...assignments].sort(newestFirst).map((a) => {
        const text = a.grade && gradeText(a.grade);
        return text && (
          <li key={a.key} className="row">
            <span className="grow">
              <CanvasLink href={`${a.origin}/courses/${a.courseId}/assignments/${a.id}`}>{a.title}</CanvasLink>
              {a.dueAt && <span className="detail">Due {dateText(a.dueAt)}</span>}
            </span>
            <span className="mono">{text}</span>
          </li>
        );
      })}
    </ul>
  );
}

function CourseGraph({ course }: { course: GradedCourse }) {
  const scored = course.assignments.filter((a) => a.grade && !a.grade.hidden && a.grade.score !== null && a.grade.pointsPossible);
  const points = scored.filter((a) => a.dueAt).sort((a, b) => a.dueAt!.localeCompare(b.dueAt!)).map((a): Point => ({
    at: Date.parse(a.dueAt!), value: (a.grade!.score! / a.grade!.pointsPossible!) * 100, label: a.title,
  }));
  const left = course.assignments.filter((a) => a.grade && gradeText(a.grade)).length - points.length;
  const lowest = Math.min(...points.map((p) => p.value));
  const low = lowest >= 60 ? 50 : Math.min(0, Math.floor(lowest / 10) * 10);
  const high = Math.max(100, Math.ceil(Math.max(...points.map((p) => p.value)) / 10) * 10);
  return (
    <>
      {points.length > 0 && (
        <LineChart
          points={points} range={[low, high]} ticks={[low, (low + 100) / 2, 100]} height={130}
          name={`Scores in ${course.name} by due date`} format={percentText}
        />
      )}
      {left > 0 && <p className="detail">{left} not on the graph, because {left === 1 ? 'it has' : 'they have'} no due date or percent.</p>}
    </>
  );
}

function Gpa({ data: { canvas, personal, now }, courses }: { data: WidgetProps['data']; courses: GradedCourse[] }) {
  const profile = personal.profile[0];
  const history = useMemo(() => gpaHistory(courses, profile, now), [courses, profile, now]);
  const counted = courses.filter((c) => c.inGpa).map((course) => ({ course, grade: gradeOf(course) })).filter((c) => c.grade.points !== null);
  const current = history.at(-1);
  if (!current) return <p className="detail">Nothing graded yet, so there is no GPA to show.</p>;
  const term = gpa(counted.map(({ course, grade }) => ({ points: grade.points, credits: course.credits })), undefined);
  const hasPrior = profile?.priorGpa != null && !!profile.priorCredits;
  const top = Math.max(4, ...history.map((p) => p.gpa));
  const low = Math.max(0, Math.min(3, Math.floor(Math.min(...history.map((p) => p.gpa)))));
  return (
    <>
      <p className="hero"><b>{current.gpa.toFixed(2)}</b> {hasPrior ? 'cumulative GPA, estimated' : 'GPA for these courses, estimated'}</p>
      {hasPrior && term !== null && <p className="detail">{term.toFixed(2)} for the courses below</p>}
      <LineChart
        points={history.map((p, i) => ({ at: p.at, value: p.gpa, label: i === history.length - 1 ? 'GPA now' : 'GPA' }))}
        range={[low, top]} ticks={Array.from({ length: Math.floor(top) - low + 1 }, (_, i) => low + i)} height={170}
        name="Cumulative GPA over time" format={(v) => v.toFixed(2)}
      />
      <table className="numbers">
        <thead><tr><th>Course</th><th>Estimate</th><th>Points</th><th>Credits</th></tr></thead>
        <tbody>
          {counted.map(({ course, grade }) => (
            <tr key={course.id} style={courseStyle(canvas, course.id)}>
              <td><span className="course">{course.name}</span></td>
              <td>{estimateText(grade)}</td><td>{grade.points!.toFixed(2)}</td><td>{number(course.credits)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="detail">
        {!hasPrior && 'To include earlier semesters, add them in Settings under Personal. '}
        Each point uses the work due by that day, because Canvas does not say when it was graded.
      </p>
    </>
  );
}

export const grades: WidgetType = {
  type: 'grades',
  name: 'Grades',
  description: 'Scores as a list or graph, and your GPA over time.',
  link: ({ course }) => ({ label: 'Weights', href: course === 'all' ? 'settings.html#grades' : `settings.html#grades/${course}` }),
  size: { w: 4, h: 4, minW: 3, minH: 2, maxW: 12, maxH: 8 },
  options: [
    {
      key: 'view', label: 'Show', default: 'list', buttons: true,
      choices: [{ value: 'list', label: 'List' }, { value: 'graph', label: 'Graph' }, { value: 'gpa', label: 'GPA' }],
    },
    { key: 'course', label: 'Course', choices: courseChoices, default: 'all' },
  ],
  View: Grades,
};
