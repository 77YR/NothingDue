import { gradeText, percentText } from '../grade-text';
import type { GradedCourse } from '../grading';
import { LineChart, type Point } from './line-chart';

/** A percent scale that leaves out the empty lower part, but never cuts off a low score. */
function percentScale(values: number[]) {
  const lowest = Math.min(...values);
  const low = lowest >= 60 ? 50 : Math.min(0, Math.floor(lowest / 10) * 10);
  const high = Math.max(100, Math.ceil(Math.max(...values) / 10) * 10);
  return { range: [low, high] as [number, number], ticks: [low, (low + 100) / 2, 100] };
}

/** Every score in a course, by due date. */
export function ScoresGraph({ course, height }: { course: GradedCourse; height: number }) {
  const scored = course.assignments.filter((a) => a.grade && !a.grade.hidden && a.grade.score !== null && a.grade.pointsPossible);
  const points = scored.filter((a) => a.dueAt).sort((a, b) => a.dueAt!.localeCompare(b.dueAt!)).map((a): Point => ({
    at: Date.parse(a.dueAt!), value: (a.grade!.score! / a.grade!.pointsPossible!) * 100, label: a.title,
  }));
  const left = course.assignments.filter((a) => a.grade && gradeText(a.grade)).length - points.length;
  return (
    <>
      {points.length > 0 && (
        <LineChart
          points={points} {...percentScale(points.map((p) => p.value))} height={height}
          name={`Scores in ${course.name} by due date`} format={percentText}
        />
      )}
      {left > 0 && <p className="detail">{left} not on the graph, because {left === 1 ? 'it has' : 'they have'} no due date or percent.</p>}
    </>
  );
}

/** The course grade over time, from `courseHistory`. */
export const CourseTrend = ({ name, history, height }: { name: string; history: { at: number; value: number }[]; height: number }) => (
  <LineChart
    points={history.map((p, i) => ({ ...p, label: i === history.length - 1 ? 'Estimate now' : 'Estimate' }))}
    {...percentScale(history.map((p) => p.value))} height={height} name={`Estimated grade in ${name} over time`} format={percentText}
  />
);

/** The GPA over time, from `gpaHistory`. */
export function GpaGraph({ history, height }: { history: { at: number; gpa: number }[]; height: number }) {
  const values = history.map((p) => p.gpa);
  const top = Math.max(4, ...values);
  const low = Math.max(0, Math.min(3, Math.floor(Math.min(...values))));
  return (
    <LineChart
      points={history.map((p, i) => ({ at: p.at, value: p.gpa, label: i === history.length - 1 ? 'GPA now' : 'GPA' }))}
      range={[low, top]} ticks={Array.from({ length: Math.floor(top) - low + 1 }, (_, i) => low + i)} height={height}
      name="Cumulative GPA over time" format={(v) => v.toFixed(2)}
    />
  );
}
