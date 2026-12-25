import { automaticColor, COUNT } from '../colors';
import { NO_PREFS } from '../course-prefs';
import type { CoursePrefs } from '../personal-store';
import type { CachedData } from '../store';
import type { CourseRecord, Enrollment } from '../types';
import type { Actions } from '../widgets/types';

const GROUPS: [Enrollment, string][] = [['current', 'Current'], ['future', 'Upcoming'], ['past', 'Past']];
/** In the order of --course-0 to --course-7 in newtab.css. */
const COLORS = ['Blue', 'Orange', 'Teal', 'Gold', 'Pink', 'Green', 'Purple', 'Red'].slice(0, COUNT);

/** `raw` has Canvas's own names and every course. */
export function CourseSettings({ raw, prefs, actions }: { raw: CachedData | null; prefs: CoursePrefs[]; actions: Actions }) {
  if (!raw || raw.courses.length === 0) {
    return (
      <section className="group">
        <h2>Courses</h2>
        <p className="detail">No courses read yet. Press "Sync with Canvas" at the top to read them.</p>
      </section>
    );
  }
  const own = new Map(prefs.map((p) => [p.key, p]));
  const save = (key: string, change: Partial<CoursePrefs>) =>
    actions.put('coursePrefs', { ...NO_PREFS, ...own.get(key), ...change, key });
  const past = raw.courses.filter((c) => c.enrollment === 'past' && !own.get(c.key)?.hidden);
  const hidden = raw.courses.filter((c) => own.get(c.key)?.hidden);
  return (
    <>
      <section className="group">
        <h2>Courses</h2>
        <p className="detail">Hidden courses still count in the GPA, which you can change on the course's page in Grades, and nothing is deleted.</p>
        {(past.length > 0 || hidden.length > 0) && (
          <div className="actions">
            {past.length > 0 && <button type="button" onClick={() => past.forEach((c) => save(c.key, { hidden: true }))}>Hide all past courses</button>}
            {hidden.length > 0 && <button type="button" onClick={() => hidden.forEach((c) => save(c.key, { hidden: false }))}>Show all courses</button>}
          </div>
        )}
      </section>
      {GROUPS.map(([enrollment, name]) => {
        const courses = raw.courses.filter((c) => c.enrollment === enrollment).sort((a, b) => a.name.localeCompare(b.name));
        return courses.length > 0 && (
          <section key={enrollment} className="group">
            <h2>{name}</h2>
            {courses.map((c) => (
              <Course key={c.key} course={c} prefs={own.get(c.key)} automatic={automaticColor(raw, c.id)} onChange={(change) => save(c.key, change)} />
            ))}
          </section>
        );
      })}
    </>
  );
}

interface CourseProps {
  course: CourseRecord;
  prefs: CoursePrefs | undefined;
  automatic: number;
  onChange(change: Partial<CoursePrefs>): void;
}

// Text is saved as typed and shown straight from the saved value, which the workspace updates at once.
function Course({ course: { name, notSeenSince }, prefs, automatic, onChange }: CourseProps) {
  const { nickname, hidden, color, info } = { ...NO_PREFS, ...prefs };
  return (
    <div className="course-setting">
      <h3>{name}</h3>
      {notSeenSince && <p className="detail">No longer listed in Canvas</p>}
      <label className="field">
        Nickname
        <input aria-label={`Nickname for ${name}`} value={nickname} onChange={(e) => onChange({ nickname: e.target.value })} />
      </label>
      <label className="field">
        Show
        <input type="checkbox" aria-label={`Show ${name}`} checked={!hidden} onChange={(e) => onChange({ hidden: !e.target.checked })} />
      </label>
      <label className="field">
        Color
        <span className="swatch" aria-hidden="true" style={{ background: `var(--course-${color ?? automatic})` }} />
        <select aria-label={`Color for ${name}`} value={color ?? ''} onChange={(e) => onChange({ color: e.target.value === '' ? null : Number(e.target.value) })}>
          <option value="">Automatic</option>
          {COLORS.map((label, i) => <option key={label} value={i}>{label}</option>)}
        </select>
      </label>
      <label>
        Details
        <textarea
          aria-label={`Details for ${name}`} rows={3} placeholder="Instructor, room, office hours" value={info}
          onChange={(e) => onChange({ info: e.target.value })}
        />
      </label>
    </div>
  );
}
