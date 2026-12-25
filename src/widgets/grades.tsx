import { useMemo } from 'react';
import { CanvasLink } from './canvas-link';
import { courseStyle } from '../colors';
import { dateText } from '../dates';
import { gpa, gpaHistory, gradedCourses, gradeOf, type GradedCourse } from '../grading';
import { estimateText, gradeText, number } from '../grade-text';
import type { AssignmentRecord } from '../types';
import { buildView, courseChoices } from '../view';
import { GpaGraph, ScoresGraph } from './grade-graphs';
import { Segments } from './segments';
import type { Choice, WidgetProps, WidgetType } from './types';

const VIEWS: Choice[] = [{ value: 'list', label: 'List' }, { value: 'graph', label: 'Graph' }, { value: 'gpa', label: 'GPA' }];

function Grades(props: WidgetProps) {
  return (
    <>
      <Segments label="Show" value={props.settings.view!} choices={VIEWS} onChange={(value) => props.onSetting('view', value)} />
      <GradesView {...props} />
    </>
  );
}

function GradesView({ data, settings }: WidgetProps) {
  const { canvas, allCanvas, personal, now } = data;
  // The GPA counts hidden courses too. The other views leave them out.
  const counted = settings.view === 'gpa' ? allCanvas : canvas;
  const all = useMemo(() => gradedCourses(counted, personal, now), [counted, personal, now]);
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
            <h3 className="course"><a href={`grades.html#${course.id}`}>{course.name}</a></h3>
            {grade.percent !== null && <span className="estimate">Estimate <span className="mono">{estimateText(grade)}</span></span>}
            <span className="detail">{freshness}{gradesUrl && <> · <CanvasLink href={gradesUrl}>Open in Canvas</CanvasLink></>}</span>
            {!graded ? <p className="detail">{unread ? "Open this course's Grades page to read its scores." : 'Nothing graded yet.'}</p>
              : settings.view === 'graph' ? <ScoresGraph course={course} height={130} />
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

function Gpa({ data: { allCanvas: canvas, personal, now }, courses }: { data: WidgetProps['data']; courses: GradedCourse[] }) {
  const profile = personal.profile[0];
  const history = useMemo(() => gpaHistory(courses, profile, now), [courses, profile, now]);
  const counted = courses.filter((c) => c.inGpa).map((course) => ({ course, grade: gradeOf(course) })).filter((c) => c.grade.points !== null);
  const current = history.at(-1);
  if (!current) return <p className="detail">Nothing graded yet, so there is no GPA to show.</p>;
  const term = gpa(counted.map(({ course, grade }) => ({ points: grade.points, credits: course.credits })), undefined);
  const hasPrior = profile?.priorGpa != null && !!profile.priorCredits;
  return (
    <>
      <p className="hero"><b>{current.gpa.toFixed(2)}</b> {hasPrior ? 'cumulative GPA, estimated' : 'GPA for these courses, estimated'}</p>
      {hasPrior && term !== null && <p className="detail">{term.toFixed(2)} for the courses below</p>}
      <GpaGraph history={history} height={170} />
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
      key: 'view', label: 'Show', default: 'list', inWidget: true, choices: VIEWS,
    },
    { key: 'course', label: 'Course', choices: courseChoices, default: 'all' },
  ],
  View: Grades,
};
