import { useState } from 'react';
import { estimateText, number } from '../grade-text';
import { gpa, gpaHistory, gradedCourses, gradeOf, STANDARD_CUTOFFS, type GradedCourse } from '../grading';
import type { Cutoff, Profile } from '../personal-store';
import { buildView } from '../view';
import { applyWhatIf, hasWhatIf, letterWorth, neededPoints, NO_WHAT_IF, type WhatIf } from '../what-if';
import { CanvasLink } from '../widgets/canvas-link';
import { GpaGraph } from '../widgets/grade-graphs';
import type { Actions } from '../widgets/types';
import { CoursePage } from './course-page';
import { useWorkspaceData } from './data';
import { EarlierSemesters } from './earlier-semesters';
import { NumberField } from './number-field';
import { useTheme } from './theme';
import { useHash } from './use-hash';

/** Letters tried out in the GPA calculator. Like what-if scores, they last while the page is open. */
interface GpaPlan {
  /** Letter by course id. */
  letters: Record<string, string>;
  added: { id: string; letter: string; credits: number | null }[];
}
const NO_PLAN: GpaPlan = { letters: {}, added: [] };

/** The overall GPA page, and one page per course. The address names the course. */
export function GradesPage() {
  const { loaded, error, actions } = useWorkspaceData();
  useTheme(); // Follows a theme change.
  const [now] = useState(() => new Date());
  const courseId = useHash();
  const [whatIfs, setWhatIfs] = useState<Record<string, WhatIf>>({});
  const [plan, setPlan] = useState(NO_PLAN);
  if (!loaded) return error && <p role="alert">{error}</p>;
  const courses = gradedCourses(loaded.allCanvas, loaded.personal, now);
  const course = courses.find((c) => c.id === courseId);
  const profile = loaded.personal.profile[0];
  return (
    <div className="grades">
      <header>
        <h1>Grades</h1>
        <select className="course-choice" aria-label="Page" value={course?.id ?? ''} onChange={(e) => { location.hash = e.target.value; }}>
          <option value="">Overall GPA</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <a className="button" href="newtab.html">Workspace</a>
        <a className="button" href="settings.html">Settings</a>
      </header>
      {error && <p role="alert">{error}</p>}
      {courses.length === 0 ? (
        <p className="notice">
          Nothing read yet. Open your <CanvasLink href={`${CANVAS_ORIGIN}/courses`}>Canvas Courses page</CanvasLink>, then the Grades page of
          each course.
        </p>
      ) : course ? (
        <CoursePage
          key={course.id} course={course} others={courses.filter((c) => c !== course)} canvas={loaded.allCanvas!}
          page={buildView(loaded.allCanvas!, now).courses.find((c) => c.id === course.id)!}
          whatIf={whatIfs[course.id] ?? NO_WHAT_IF} setWhatIf={(next) => setWhatIfs({ ...whatIfs, [course.id]: next })} now={now} actions={actions}
        />
      ) : <Overall courses={courses} profile={profile} whatIfs={whatIfs} plan={plan} setPlan={setPlan} now={now} actions={actions} />}
    </div>
  );
}

interface OverallProps {
  courses: GradedCourse[];
  profile: Profile | undefined;
  whatIfs: Record<string, WhatIf>;
  plan: GpaPlan;
  setPlan(next: GpaPlan): void;
  now: Date;
  actions: Actions;
}

const usable = (cutoffs: Cutoff[]) => cutoffs.filter((c) => c.from !== null);
const cutoffsOf = (c: GradedCourse) => usable(c.setup.cutoffs ?? STANDARD_CUTOFFS);

function Overall({ courses, profile, whatIfs, plan, setPlan, now, actions }: OverallProps) {
  const counted = courses.filter((c) => c.inGpa).map((course) => {
    const whatIf = whatIfs[course.id] ?? NO_WHAT_IF;
    const real = gradeOf(course);
    const tried = hasWhatIf(whatIf);
    const base = tried ? gradeOf(course, applyWhatIf(course, whatIf)) : real;
    const chosen = cutoffsOf(course).find((c) => c.letter === plan.letters[course.id]);
    return { course, real, tried, base, chosen, points: chosen ? chosen.points : base.points };
  });
  const added = plan.added.map((a) => ({ credits: a.credits ?? 0, points: STANDARD_CUTOFFS.find((c) => c.letter === a.letter)!.points }));
  const history = gpaHistory(courses, profile, now);
  const current = history.at(-1)?.gpa ?? null;
  const changed = plan.added.some((a) => a.credits) || counted.some((c) => c.chosen || c.tried);
  const planned = gpa([...counted.map((c) => ({ points: c.points, credits: c.course.credits })), ...added], profile);
  const hasPrior = profile?.priorGpa != null && !!profile.priorCredits;
  const leftOut = courses.filter((c) => !c.inGpa);
  return (
    <>
      <section className="group">
        <h2>Overall GPA</h2>
        {current === null ? <p className="detail">Nothing graded yet, so there is no GPA to show.</p> : (
          <>
            <p className="hero"><b>{current.toFixed(2)}</b> {hasPrior ? 'cumulative, estimated' : 'for these courses, estimated'}</p>
            <GpaGraph history={history} height={220} />
          </>
        )}
        <p className="detail">
          {!hasPrior && 'Earlier semesters are not included until you add them below. '}
          The graph uses real grades only, by due date, because Canvas does not say when work was graded.
        </p>
      </section>

      <section className="group">
        <h2>GPA calculator</h2>
        <p className="detail">Try a letter for any course, or add a future one. Nothing here is saved or changes your real grades.</p>
        <div className="wide">
          <table className="numbers">
            <thead><tr><th>Course</th><th>Estimate</th><th>Try</th><th>Points</th><th>Credits</th></tr></thead>
            <tbody>
              {counted.map(({ course, real, tried, base, chosen, points }) => (
                <tr key={course.id}>
                  <td><a href={`#${course.id}`}>{course.name}</a></td>
                  <td>{real.percent === null ? '–' : estimateText(real)}</td>
                  <td>
                    <select
                      aria-label={`Try a grade in ${course.name}`} value={chosen?.letter ?? ''}
                      onChange={(e) => setPlan({ ...plan, letters: { ...plan.letters, [course.id]: e.target.value } })}
                    >
                      <option value="">{base.points === null ? 'Not counted yet' : tried ? `What-if: ${estimateText(base)}` : 'Estimate'}</option>
                      {cutoffsOf(course).map((c) => <option key={c.letter} value={c.letter}>{c.letter}</option>)}
                    </select>
                  </td>
                  <td>{points === null ? '–' : points.toFixed(2)}</td>
                  <td>{number(course.credits)}</td>
                </tr>
              ))}
              {plan.added.map((a, i) => {
                const change = (by: Partial<typeof a>) => setPlan({ ...plan, added: plan.added.map((x) => (x === a ? { ...a, ...by } : x)) });
                const name = `Future course ${i + 1}`;
                return (
                  <tr key={a.id}>
                    <td>
                      {name}{' '}
                      <button type="button" className="quiet" aria-label={`Remove ${name}`} onClick={() => setPlan({ ...plan, added: plan.added.filter((x) => x !== a) })}>Remove</button>
                    </td>
                    <td>–</td>
                    <td>
                      <select aria-label={`${name} grade`} value={a.letter} onChange={(e) => change({ letter: e.target.value })}>
                        {usable(STANDARD_CUTOFFS).map((c) => <option key={c.letter} value={c.letter}>{c.letter}</option>)}
                      </select>
                    </td>
                    <td>{added[i]!.points.toFixed(2)}</td>
                    <td><NumberField label={`${name} credits`} max={300} value={a.credits} onChange={(credits) => change({ credits })} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="actions">
          <button type="button" onClick={() => setPlan({ ...plan, added: [...plan.added, { id: crypto.randomUUID(), letter: 'A', credits: 3 }] })}>Add a future course</button>
          {plan !== NO_PLAN && <button type="button" onClick={() => setPlan(NO_PLAN)}>Reset calculator</button>}
        </div>
        <p className="hero" aria-live="polite">
          <b>{planned === null ? '–' : planned.toFixed(2)}</b> {changed ? 'what-if GPA' : 'same as now, until you try something'}
          {changed && planned !== null && current !== null && ` (${planned >= current ? '+' : '−'}${Math.abs(planned - current).toFixed(2)})`}
        </p>
        {leftOut.length > 0 && <p className="detail">Not counted in your GPA: {leftOut.map((c) => c.name).join(', ')}. You can change that on each course's page.</p>}
      </section>

      <GpaNeed counted={counted} added={added} profile={profile} />
      <EarlierSemesters profile={profile} actions={actions} />
    </>
  );
}

interface GpaNeedProps {
  counted: { course: GradedCourse; points: number | null }[];
  added: { points: number; credits: number }[];
  profile: Profile | undefined;
}

function GpaNeed({ counted, added, profile }: GpaNeedProps) {
  const [target, setTarget] = useState<number | null>(null);
  const [where, setWhere] = useState('');
  const open = counted.filter((c) => c.course.credits > 0);
  const one = open.find((c) => c.course.id === where);
  const prior = profile?.priorGpa != null && profile.priorCredits ? [{ points: profile.priorGpa, credits: profile.priorCredits }] : [];
  const missing = one ? open.filter((c) => c !== one && c.points === null) : [];
  return (
    <section className="group">
      <h2>What do I need?</h2>
      <div className="field">
        For a GPA of
        <NumberField label="Target GPA" max={10} value={target} placeholder="3.5" onChange={setTarget} />
      </div>
      <label className="field">
        I need, in
        <select value={one ? where : ''} onChange={(e) => setWhere(e.target.value)}>
          <option value="">All courses, on average</option>
          {open.map(({ course }) => <option key={course.id} value={course.id}>{course.name}</option>)}
        </select>
      </label>
      <p aria-live="polite">{open.length === 0 ? 'No course counts in your GPA yet.' : target === null ? 'Enter the GPA you want.' : answer(target)}</p>
      {missing.length > 0 && <p className="detail">Left out, because there is no grade yet: {missing.map((c) => c.course.name).join(', ')}. Try a letter for them in the calculator.</p>}
      <p className="detail">{one ? 'Uses your other courses as they are in the calculator above' : 'Uses future courses as they are in the calculator above'}{prior.length > 0 && ', and your earlier semesters'}.</p>
    </section>
  );

  function answer(goal: number) {
    if (one) {
      const others = open.filter((c) => c !== one && c.points !== null).map((c) => ({ points: c.points!, credits: c.course.credits }));
      const points = neededPoints(goal, [...others, ...added, ...prior], one.course.credits);
      const cutoffs = cutoffsOf(one.course);
      if (points <= 0) return <>Any grade in {one.course.name} is enough.</>;
      const letter = letterWorth(points, cutoffs);
      return letter
        ? <>You need at least <strong>{letter.letter}</strong> in {one.course.name}, which is {number(letter.from!)}% or more.</>
        : <><strong>Not possible</strong> with {one.course.name} alone. It would take {points.toFixed(2)} points, and the most it gives is {best([one.course]).toFixed(2)}.</>;
    }
    const credits = open.reduce((sum, c) => sum + c.course.credits, 0);
    const points = neededPoints(goal, [...added, ...prior], credits);
    const most = best(open.map((c) => c.course));
    if (points <= 0) return <>Any grades this semester are enough.</>;
    return points > most + 1e-9
      ? <><strong>Not possible</strong> this semester. It would take an average of {points.toFixed(2)} points, and the most is {most.toFixed(2)}.</>
      : <>Your courses need to average <strong>{(Math.ceil(points * 100 - 1e-6) / 100).toFixed(2)}</strong> points, weighted by credit hours. {letterWorth(points, usable(STANDARD_CUTOFFS))?.letter} in every course would do it.</>;
  }
}

/** The highest average points these courses can give. */
const best = (courses: GradedCourse[]) =>
  courses.reduce((sum, c) => sum + c.credits * Math.max(0, ...cutoffsOf(c).map((l) => l.points)), 0) / courses.reduce((sum, c) => sum + c.credits, 0);
