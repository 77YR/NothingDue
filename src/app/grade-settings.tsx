import { useState } from 'react';
import {
  copySetup, DEFAULT_CREDITS, gradeOf, isWeighted, rulesFor, STANDARD_CUTOFFS, weightProblem, type GradedCourse, type Rule,
} from '../grading';
import type { CourseGrading, WeightRule } from '../personal-store';
import { estimateText } from '../grade-text';
import type { Actions } from '../widgets/types';
import { NumberField } from './number-field';

/** Settings, Grades: how each course's grade is worked out. The address names the course. */
export function GradeSettings({ courses, courseId, actions }: { courses: GradedCourse[]; courseId: string | undefined; actions: Actions }) {
  const course = courses.find((c) => c.id === courseId) ?? courses.find((c) => c.assignments.length > 0) ?? courses[0];
  if (!course) return <section className="group"><h2>Grades</h2><p className="detail">Open your Canvas Courses page first, so your courses are known.</p></section>;
  return (
    <>
      <section className="group">
        <h2>Grades</h2>
        <label className="field">
          Course
          <select value={course.id} onChange={(e) => { location.hash = `grades/${e.target.value}`; }}>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <p>Estimate now: <strong className="mono">{estimateText(gradeOf(course))}</strong></p>
      </section>
      <CourseSetup key={course.id} course={course} others={courses.filter((c) => c !== course)} actions={actions} />
    </>
  );
}

/** The weights, cutoffs and credits of one course. Also at the bottom of its page in Grades. */
export function CourseSetup({ course, others, actions }: { course: GradedCourse; others: GradedCourse[]; actions: Actions }) {
  const { setup, rules } = course;
  const save = (change: Partial<CourseGrading>) => actions.put('grading', { ...setup, ...change });
  const setRule = (rule: Rule, change: Partial<WeightRule>) => {
    const next: WeightRule = { name: rule.name, weight: rule.own?.weight ?? null, dropLowest: rule.own?.dropLowest ?? null, ...change };
    const weights = setup.weights.map((w) => (w === rule.own ? next : w));
    if (!rule.own) weights.push(next);
    // A row for work this course does not have stays until it is removed. The others go back to Canvas's numbers when emptied.
    save({ weights: weights.filter((w) => w !== next || !rule.canvas || w.weight !== null || w.dropLowest !== null) });
  };
  const cutoffs = setup.cutoffs ?? STANDARD_CUTOFFS;
  const setCutoff = (letter: string, change: { from?: number | null; points?: number }) =>
    save({ cutoffs: cutoffs.map((c) => (c.letter === letter ? { ...c, ...change } : c)) });
  const problem = weightProblem(rules);
  const { byRule } = gradeOf(course);
  return (
    <>
      {others.length > 0 && <CopySetup from={course} others={others} actions={actions} />}
      <section className="group">
        <h3>Weights</h3>
        <p className="detail">
          {rules.some((r) => r.canvas?.weight != null) ? "Canvas's numbers are filled in. Type over any that are wrong."
            : isWeighted(rules) ? 'Canvas gives no weights for this course, so yours are used.'
            : rules.length > 0 ? 'Canvas gives no weights for this course, so every point counts the same until you add them.'
            : "Open this course's Grades page in Canvas to read its kinds of work."}
        </p>
        {rules.length > 0 && (
          <table className="numbers">
            <thead><tr><th>Kind of work</th><th>Weight %</th><th>Drop lowest</th><th>Score</th></tr></thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.name}>
                  <td>
                    {r.name}
                    {!r.canvas && (
                      <span className="detail">
                        No such work in this course yet{' '}
                        <button type="button" className="quiet" aria-label={`Remove ${r.name}`} onClick={() => save({ weights: setup.weights.filter((w) => w !== r.own) })}>Remove</button>
                      </span>
                    )}
                  </td>
                  <td><NumberField label={`${r.name} weight`} max={1000} value={r.own?.weight ?? null} placeholder={r.canvas?.weight?.toString() ?? ''} onChange={(weight) => setRule(r, { weight })} /></td>
                  <td><NumberField label={`${r.name} drop lowest`} max={100} value={r.own?.dropLowest ?? null} placeholder={String(r.canvas?.dropLowest ?? 0)} onChange={(n) => setRule(r, { dropLowest: n === null ? null : Math.floor(n) })} /></td>
                  <td>{byRule.has(r.name) ? `${byRule.get(r.name)!.toFixed(1)}%` : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {isWeighted(rules) && <p className={problem ? 'warning' : 'detail'}>{problem ?? 'The weights add up to 100%.'}</p>}
        {setup.weights.length > 0 && <button type="button" onClick={() => save({ weights: [] })}>{rules.some((r) => r.canvas?.weight != null) ? "Use Canvas's weights" : 'Clear weights'}</button>}
      </section>
      <section className="group">
        <h3>Letter cutoffs</h3>
        <p className="detail">The lowest percent for each letter. Leave a letter empty if the course does not use it. Check these against your syllabus.</p>
        <table className="numbers cutoffs">
          <thead><tr><th>Letter</th><th>From %</th><th>GPA points</th></tr></thead>
          <tbody>
            {cutoffs.map((c) => (
              <tr key={c.letter}>
                <td>{c.letter}</td>
                <td><NumberField label={`${c.letter} from`} max={1000} value={c.from} onChange={(from) => setCutoff(c.letter, { from })} /></td>
                <td><NumberField label={`${c.letter} points`} max={10} value={c.points} onChange={(points) => points !== null && setCutoff(c.letter, { points })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {setup.cutoffs && <button type="button" onClick={() => save({ cutoffs: null })}>Use the standard cutoffs</button>}
      </section>
      <section className="group">
        <h3>GPA</h3>
        <div className="field">
          Credit hours
          <NumberField label="Credit hours" max={30} value={setup.credits} placeholder={String(DEFAULT_CREDITS)} onChange={(credits) => save({ credits })} />
        </div>
        <label className="field">
          Count this course in the GPA
          <input type="checkbox" checked={course.inGpa} onChange={(e) => save({ inGpa: e.target.checked })} />
        </label>
      </section>
    </>
  );
}

function CopySetup({ from, others, actions }: { from: GradedCourse; others: GradedCourse[]; actions: Actions }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [copied, setCopied] = useState<{ before: CourseGrading[]; notes: string[] } | null>(null);
  const copy = () => {
    const targets = others.filter((c) => picked.includes(c.key));
    const notes = targets.flatMap((to) => {
      const next = copySetup(from, to);
      actions.put('grading', next);
      const problem = weightProblem(rulesFor(to.assignments, next.weights));
      return problem ? [`${to.name}: ${problem}`] : [];
    });
    setCopied({ before: targets.map((c) => c.setup), notes });
    setPicked([]);
  };
  const undo = () => {
    copied!.before.forEach((setup) => actions.put('grading', setup));
    setCopied(null);
  };
  return (
    <details className="group">
      <summary>Copy this course's setup to other courses</summary>
      <p className="detail">Replaces the weights and cutoffs of the courses you pick. Weights go to kinds of work with the same name. Credit hours stay.</p>
      <label><input type="checkbox" checked={picked.length === others.length} onChange={(e) => setPicked(e.target.checked ? others.map((c) => c.key) : [])} />All courses</label>
      {others.map((c) => (
        <label key={c.key}>
          <input
            type="checkbox" checked={picked.includes(c.key)}
            onChange={(e) => setPicked(e.target.checked ? [...picked, c.key] : picked.filter((k) => k !== c.key))}
          />
          {c.name}
        </label>
      ))}
      <button type="button" className="primary" disabled={picked.length === 0} onClick={copy}>
        {picked.length === 0 ? 'Copy' : `Copy to ${picked.length} ${picked.length === 1 ? 'course' : 'courses'}`}
      </button>
      {copied && (
        <div role="status">
          <p>Copied to {copied.before.length} {copied.before.length === 1 ? 'course' : 'courses'}. <button type="button" onClick={undo}>Undo</button></p>
          {copied.notes.map((note) => <p key={note} className="warning">{note}</p>)}
        </div>
      )}
    </details>
  );
}
