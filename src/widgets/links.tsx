import { useId, useState, type FormEvent } from 'react';
import { courseStyle } from '../colors';
import type { QuickLink } from '../personal-store';
import { safeUrl } from '../urls';
import { courseChoices } from '../view';
import { ConfirmButton } from './confirm-button';
import type { Actions, WidgetProps, WidgetType, WorkspaceData } from './types';

export interface Course {
  /** The `key` of its CourseRecord. */
  key: string;
  id: string;
  name: string;
}

/**
 * `listed` is the courses to offer: without hidden ones. `known` also has every other saved course, to name the
 * course of the student's own records.
 */
export function coursesOf({ canvas, allCanvas, personal, now }: WorkspaceData): { listed: Course[]; known: Map<string, Course> } {
  const known = new Map<string, Course>();
  if (!allCanvas) return { listed: [], known };
  const of = (id: string, name: string): Course => ({ key: [allCanvas.origin, allCanvas.userId, id].join('|'), id, name });
  const add = (course: Course) => known.set(course.key, course);
  for (const a of allCanvas.assignments) add(of(a.courseId, `Course ${a.courseId}`));
  for (const c of allCanvas.courses) add(of(c.id, c.name));
  const listed = courseChoices({ canvas, allCanvas, personal, now }).slice(1).map((c) => of(c.value, c.label));
  listed.forEach(add);
  return { listed, known };
}

interface CourseSelectProps {
  data: WorkspaceData;
  label: string;
  none: string;
  value: string | null;
  onChange(key: string | null): void;
}

/** Keeps a course that is no longer listed, so that looking at a record does not change its course. */
export function CourseSelect({ data, label, none, value, onChange }: CourseSelectProps) {
  const { listed, known } = coursesOf(data);
  return (
    <select aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{none}</option>
      {listed.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
      {value && !listed.some((c) => c.key === value) && <option value={value}>{known.get(value)?.name ?? 'Unknown course'}</option>}
    </select>
  );
}

interface FormProps {
  data: WorkspaceData;
  actions: Actions;
  /** The link being edited. Left out to add one. */
  link?: QuickLink;
  /** The course a new link starts in. */
  courseKey?: string | null;
  onDone?(): void;
}

function LinkForm({ data, actions, link, courseKey = null, onDone }: FormProps) {
  const [url, setUrl] = useState(link?.url ?? '');
  const [title, setTitle] = useState(link?.title ?? '');
  const [course, setCourse] = useState(link ? link.courseKey : courseKey);
  const [bad, setBad] = useState(false);
  const errorId = useId();
  const save = (e: FormEvent) => {
    e.preventDefault();
    const safe = safeUrl(url);
    setBad(!safe);
    if (!safe) return;
    actions.put('links', {
      id: link?.id ?? crypto.randomUUID(), title: title.trim() || new URL(safe).host, url: safe, courseKey: course,
      createdAt: link?.createdAt ?? new Date().toISOString(),
    });
    if (!link) {
      setUrl('');
      setTitle('');
      setCourse(courseKey);
    }
    onDone?.();
  };
  return (
    <form className="row" aria-label={link ? `Edit ${link.title}` : 'Add a link'} onSubmit={save} noValidate>
      <input
        className="grow" aria-label="Link address" placeholder="Address, such as example.com" value={url}
        aria-invalid={bad || undefined} aria-describedby={bad ? errorId : undefined}
        onChange={(e) => { setUrl(e.target.value); setBad(false); }}
      />
      {bad && <p className="warning link-error" role="alert" id={errorId}>Enter a web address, such as example.com. Only http and https links can be saved.</p>}
      <input className="grow" aria-label="Link name" placeholder="Name (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
      <CourseSelect data={data} label="Link course" none="General" value={course} onChange={setCourse} />
      <button type="submit" className="primary">{link ? 'Save' : 'Add link'}</button>
    </form>
  );
}

interface Group {
  id: string;
  name: string;
  courseId?: string;
  info: string;
  links: QuickLink[];
}

/** General first, then courses by name, then links whose course is not saved any more. */
function groupsOf(data: WorkspaceData, filter: string): Group[] {
  const { listed, known } = coursesOf(data);
  const links = [...data.personal.links].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const general = { id: 'general', name: 'General', info: '', links: links.filter((l) => !l.courseKey) };
  const courses = [...known.values()].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({
    id: c.key, name: c.name, courseId: c.id,
    info: data.personal.coursePrefs.find((p) => p.key === c.key)?.info.trim() ?? '',
    links: links.filter((l) => l.courseKey === c.key),
  }));
  const other = { id: 'other', name: 'Other courses', info: '', links: links.filter((l) => l.courseKey && !known.has(l.courseKey)) };
  if (filter === 'general') return general.links.length ? [general] : [];
  // A hidden course's details stay out of the list unless the student saved a link for it.
  const shown = new Set(listed.map((c) => c.key));
  const filled = courses.filter((c) => c.links.length > 0 || (c.info && shown.has(c.id)));
  if (filter !== 'all') return filled.filter((c) => c.courseId === filter);
  return [general, ...filled, other].filter((g: Group) => g.links.length > 0 || g.info);
}

function Links({ data, settings, actions }: WidgetProps) {
  const filter = settings.course ?? 'all';
  const [editing, setEditing] = useState<string | null>(null);
  const [startOpen] = useState(() => data.personal.links.length === 0);
  const groups = groupsOf(data, filter);
  const courseKey = coursesOf(data).listed.find((c) => c.id === filter)?.key ?? null;
  return (
    <div className="links">
      {groups.length === 0 && <p className="detail">No links yet.</p>}
      {groups.map((group) => (
        <section key={group.id}>
          <h3 className={group.courseId ? 'course' : undefined} style={group.courseId ? courseStyle(data.allCanvas, group.courseId) : undefined}>
            {group.name}
          </h3>
          {group.info && <p className="detail link-info">{group.info}</p>}
          <ul>
            {group.links.map((link) => {
              // Checked again here, so that bad saved data never becomes a clickable address.
              const href = typeof link.url === 'string' ? safeUrl(link.url) : null;
              const open = editing === link.id;
              return (
                <li key={link.id}>
                  <div className="row">
                    <span className="grow">
                      {href ? <a href={href} target="_blank" rel="noopener noreferrer">{link.title}</a> : link.title}
                      {!href && <span className="detail">This address cannot be opened.</span>}
                    </span>
                    <button
                      type="button" className="quiet" aria-label={`${open ? 'Close' : 'Edit'} ${link.title}`} aria-expanded={open}
                      onClick={() => setEditing(open ? null : link.id)}
                    >
                      {open ? 'Close' : 'Edit'}
                    </button>
                  </div>
                  {open && (
                    <div className="edit">
                      <LinkForm data={data} actions={actions} link={link} onDone={() => setEditing(null)} />
                      <div className="row">
                        <ConfirmButton label="Delete link" confirm="Click again to delete" onConfirm={() => actions.remove('links', link.id)} />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <details open={startOpen}>
        <summary>Add a link</summary>
        <LinkForm key={filter} data={data} actions={actions} courseKey={courseKey} />
      </details>
    </div>
  );
}

export const links: WidgetType = {
  type: 'links',
  name: 'Quick links',
  description: 'Web addresses you use often.',
  size: { w: 4, h: 3, minW: 3, minH: 2, maxW: 12, maxH: 8 },
  options: [
    {
      key: 'course', label: 'Course', default: 'all',
      choices: (data) => [{ value: 'all', label: 'All' }, { value: 'general', label: 'General' }, ...courseChoices(data).slice(1)],
    },
  ],
  View: Links,
};
