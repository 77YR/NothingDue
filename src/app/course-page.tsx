import { useState } from 'react';
import { courseStyle } from '../colors';
import { dateText } from '../dates';
import { estimateText, gradeText, number, percentText } from '../grade-text';
import { courseHistory, gradeOf, isWeighted, letterFor, STANDARD_CUTOFFS, weightedPercent, weightProblem, type GradedCourse } from '../grading';
import type { CachedData } from '../store';
import type { AssignmentRecord } from '../types';
import type { ViewCourse } from '../view';
import { applyWhatIf, canCount, hasWhatIf, neededScore, NO_WHAT_IF, type AddedWork, type WhatIf } from '../what-if';
import { CanvasLink } from '../widgets/canvas-link';
import { CourseTrend, ScoresGraph } from '../widgets/grade-graphs';
import { Segments } from '../widgets/segments';
import type { Actions } from '../widgets/types';
import { CourseSetup } from './grade-settings';
import { NumberField } from './number-field';

interface Props {
  course: GradedCourse;
  others: GradedCourse[];
  canvas: CachedData;
  page: ViewCourse;
  whatIf: WhatIf;
  setWhatIf(next: WhatIf): void;
  now: Date;
  actions: Actions;
}

/** Everything about one course's grade: real, made up, and needed. */
export function CoursePage({ course, others, canvas, page, whatIf, setWhatIf, now, actions }: Props) {
  const [graph, setGraph] = useState('grade');
  const real = gradeOf(course);
  const history = courseHistory(course, now);
  const problem = weightProblem(course.rules);
  return (
    <>
      <section className="group" style={courseStyle(canvas, course.id)}>
        <h2 className="course">{course.name}</h2>
        {page.gradesUrl && <CanvasLink href={page.gradesUrl}>Open in Canvas</CanvasLink>}
        <p className="hero"><b>{estimateText(real)}</b> {real.percent !== null && 'estimated'}</p>
        {real.percent !== null && (
          <>
            <Segments label="Graph" value={graph} choices={[{ value: 'grade', label: 'Course grade' }, { value: 'scores', label: 'Each score' }]} onChange={setGraph} />
            {graph === 'grade' ? <CourseTrend name={course.name} history={history} height={200} /> : <ScoresGraph course={course} height={200} />}
          </>
        )}
        {course.assignments.length === 0 && <p>Open this course's Grades page in Canvas to read its assignments and scores. You can still try made-up work below.</p>}
        {problem && <p className="warning">{problem}</p>}
        <p className="detail">
          {page.freshness}. {page.partial && 'Only one grading period has been read. '}{page.problem} The estimate uses graded work and the weights and
          cutoffs below. Your instructor's total can differ.
        </p>
      </section>
      <WhatIfScores course={course} whatIf={whatIf} setWhatIf={setWhatIf} />
      <CourseNeed course={course} whatIf={whatIf} />
      <Calculator course={course} whatIf={whatIf} />
      <h2 className="part">Weights and cutoffs</h2>
      <CourseSetup course={course} others={others} actions={actions} />
    </>
  );
}

const hasScore = (a: AssignmentRecord) => !!a.grade && !a.grade.hidden && a.grade.score !== null;
/** Work without a score first, then the newest. */
const openFirst = (a: AssignmentRecord, b: AssignmentRecord) =>
  Number(hasScore(a)) - Number(hasScore(b)) || (b.dueAt ?? '').localeCompare(a.dueAt ?? '') || a.title.localeCompare(b.title);

function WhatIfScores({ course, whatIf, setWhatIf }: Pick<Props, 'course' | 'whatIf' | 'setWhatIf'>) {
  const work = course.assignments.filter(canCount).sort(openFirst);
  const skipped = course.assignments.length - work.length;
  const setScore = (id: string, score: number | null) => {
    const { [id]: _, ...scores } = whatIf.scores;
    setWhatIf({ ...whatIf, scores: score === null ? scores : { ...scores, [id]: score } });
  };
  const tried = hasWhatIf(whatIf);
  return (
    <section className="group">
      <h2>What-if scores</h2>
      <p className="detail">Type a score to see what it does to your grade. Nothing here is saved or changes your real grades.</p>
      <div className="wide scroll" tabIndex={0} role="group" aria-label="What-if scores">
        <table className="numbers">
          <thead><tr><th>Assignment</th><th>Score now</th><th>What if</th><th>Out of</th></tr></thead>
          <tbody>
            {whatIf.added.map((a, i) => {
              const name = `Made-up work ${i + 1}`;
              const change = (by: Partial<AddedWork>) => setWhatIf({ ...whatIf, added: whatIf.added.map((x) => (x === a ? { ...a, ...by } : x)) });
              return (
                <tr key={a.id}>
                  <td>
                    {name}{' '}
                    <button type="button" className="quiet" aria-label={`Remove ${name}`} onClick={() => setWhatIf({ ...whatIf, added: whatIf.added.filter((x) => x !== a) })}>Remove</button>
                    <KindChoice course={course} label={`${name} kind`} value={a.kind} onChange={(kind) => change({ kind })} />
                  </td>
                  <td>–</td>
                  <td><NumberField label={`${name} score`} max={100000} value={a.score} onChange={(score) => change({ score })} /></td>
                  <td><NumberField label={`${name} out of`} max={100000} value={a.possible} onChange={(possible) => change({ possible })} /></td>
                </tr>
              );
            })}
            {work.map((a) => {
              const possible = a.grade?.pointsPossible ?? null;
              return (
                <tr key={a.id}>
                  <td>{a.title}<span className="detail">{[a.group?.name, a.dueAt && `due ${dateText(a.dueAt)}`].filter(Boolean).join(' · ')}</span></td>
                  <td>{(a.grade && gradeText(a.grade)) ?? '–'}</td>
                  <td>{possible === null ? '–' : <NumberField label={`What if: ${a.title}`} max={100000} value={whatIf.scores[a.id] ?? null} onChange={(score) => setScore(a.id, score)} />}</td>
                  <td>{possible === null ? 'Not known' : number(possible)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {skipped > 0 && <p className="detail">{skipped} not listed, because {skipped === 1 ? 'it is' : 'they are'} excused or left out of the course grade.</p>}
      <div className="actions">
        <button type="button" className="primary" onClick={() => setWhatIf({ ...whatIf, added: [...whatIf.added, newWork(course)] })}>Add made-up work</button>
        {whatIf !== NO_WHAT_IF && <button type="button" onClick={() => setWhatIf(NO_WHAT_IF)}>Clear what-ifs</button>}
      </div>
      <p className="hero" aria-live="polite">
        <b>{estimateText(gradeOf(course, applyWhatIf(course, whatIf)))}</b> {tried ? `what-if grade, now ${estimateText(gradeOf(course))}` : 'same as now, until you try a score'}
      </p>
    </section>
  );
}

const newWork = (course: GradedCourse): AddedWork => ({ id: `new-${crypto.randomUUID()}`, kind: course.rules[0]?.name ?? null, score: null, possible: 100 });

function KindChoice({ course, label, value, onChange }: { course: GradedCourse; label: string; value: string | null; onChange(kind: string): void }) {
  if (course.rules.length === 0) return null;
  return (
    <select aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      {course.rules.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
    </select>
  );
}

function CourseNeed({ course, whatIf }: Pick<Props, 'course' | 'whatIf'>) {
  const open = course.assignments.filter((a) => canCount(a) && !hasScore(a) && a.grade?.pointsPossible)
    .sort((a, b) => (a.dueAt ?? '9').localeCompare(b.dueAt ?? '9') || a.title.localeCompare(b.title));
  const [picked, setPicked] = useState<string | null>(null);
  const [other, setOther] = useState(() => {
    const test = course.rules.find((r) => /exam|test|final|midterm/i.test(r.name));
    return { ...newWork(course), ...(test && { kind: test.name }) };
  });
  const [target, setTarget] = useState<number | null>(null);
  const item = open.find((a) => a.id === (picked ?? open[0]?.id));
  const possible = item ? item.grade!.pointsPossible! : other.possible;
  const kind = course.rules.some((r) => r.name === other.kind) ? other.kind : (course.rules[0]?.name ?? null);
  const need = (percent: number) => neededScore(course, whatIf, item ? item.id : { ...other, kind }, percent);
  const letters = (course.setup.cutoffs ?? STANDARD_CUTOFFS).filter((c) => c.from !== null).sort((a, b) => b.from! - a.from!);
  const goals = [...(target === null ? [] : [{ name: 'Your target', from: target }]), ...letters.filter((c) => c.from! > 0).map((c) => ({ name: c.letter, from: c.from! }))];
  return (
    <section className="group">
      <h2>What do I need?</h2>
      <label className="field">
        On
        <select value={item?.id ?? ''} onChange={(e) => setPicked(e.target.value)}>
          {open.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
          <option value="">A test or assignment not listed</option>
        </select>
      </label>
      {!item && (
        <>
          {course.rules.length > 0 && <div className="field">Kind of work<KindChoice course={course} label="Kind of work" value={kind} onChange={(k) => setOther({ ...other, kind: k })} /></div>}
          <div className="field">Out of<NumberField label="Out of" max={100000} value={other.possible} onChange={(p) => setOther({ ...other, possible: p })} /></div>
        </>
      )}
      <div className="field">To finish with a percent of your own<NumberField label="Target percent" max={1000} value={target} onChange={setTarget} /></div>
      {!possible ? <p>Enter how many points it is out of.</p> : need(0).kind === 'no-weight' ? (
        <p className="warning">This kind of work has no weight, so no score changes your grade. Set its weight at the bottom of this page.</p>
      ) : (
        <table className="numbers" aria-live="polite">
          <thead><tr><th>To get</th><th>From</th><th>You need</th></tr></thead>
          <tbody>
            {goals.map(({ name, from }) => {
              const result = need(from);
              return (
                <tr key={name}>
                  <td>{name}</td>
                  <td>{percentText(from)}</td>
                  <td className={result.kind === 'score' ? undefined : 'impossible'}>
                    {result.kind === 'score' ? <><strong>{number(result.score)}</strong> / {number(possible)} · {percentText((result.score / possible) * 100)}</>
                      : result.kind === 'any' ? 'Any score' : result.kind === 'impossible' ? `Not possible, at most ${percentText(result.best)}` : '–'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="detail">Counts your graded work{hasWhatIf(whatIf) && ', your what-if scores'} and this one. Other work that is not graded yet is left out, so it can still move your grade.</p>
    </section>
  );
}

function Calculator({ course, whatIf }: Pick<Props, 'course' | 'whatIf'>) {
  const [averages, setAverages] = useState<Record<string, number>>({});
  const { rules } = course;
  const now = gradeOf(course, applyWhatIf(course, whatIf)).byRule;
  const percent = weightedPercent(rules, new Map([...now, ...Object.entries(averages)]));
  const letter = percent === null ? null : letterFor(percent, course.setup.cutoffs ?? STANDARD_CUTOFFS)?.letter ?? null;
  return (
    <section className="group">
      <h2>Grade calculator</h2>
      {!isWeighted(rules) ? (
        <p>This works by weights, and this course has none. Add them at the bottom of this page, or use What-if scores above, which works without them.</p>
      ) : (
        <>
          <p className="detail">Type the average you expect to end with for each kind of work. An empty one uses your average now{hasWhatIf(whatIf) && ', with your what-if scores'}.</p>
          <table className="numbers">
            <thead><tr><th>Kind of work</th><th>Weight</th><th>Average %</th></tr></thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td>{r.weight === null ? 'None' : percentText(r.weight)}</td>
                  <td>
                    <NumberField
                      label={`${r.name} average`} max={1000} value={averages[r.name] ?? null} placeholder={now.has(r.name) ? number(now.get(r.name)!) : ''}
                      onChange={(average) => {
                        const { [r.name]: _, ...rest } = averages;
                        setAverages(average === null ? rest : { ...rest, [r.name]: average });
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hero" aria-live="polite"><b>{estimateText({ percent, letter })}</b> with these averages</p>
        </>
      )}
    </section>
  );
}
