import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { CanvasLink } from './canvas-link';
import { dateText, endOfDay, localDay } from '../dates';
import type { Plan, Priority, Subtask, Task } from '../personal-store';
import { buildTodo, courseKeyOf, PRIORITIES, todoCourseChoices, type TodoItem } from '../todo';
import { ConfirmButton } from './confirm-button';
import { TextField } from './text-field';
import type { Actions, WidgetProps, WidgetType, WorkspaceData } from './types';

/** The finished list grows all semester, so only this many are drawn until asked. */
const FINISHED_SHOWN = 50;
/** How long typing must pause before notes are saved. */
const PAUSE = 300;

function Todo({ data, settings, actions }: WidgetProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  // Read when an editor saves late, such as while it closes, so that it changes the record as it is by then.
  const current = useRef(data);
  current.current = data;
  const { open, finished } = buildTodo(data, { source: settings.source!, sort: settings.sort!, course: settings.course });
  const time = (i: TodoItem) => (i.dueAt ? Date.parse(i.dueAt) : -Infinity);
  const newest = [...finished].sort((a, b) => (time(a) === time(b) ? 0 : time(b) - time(a)));
  const list = (items: TodoItem[]) => (
    <ul>
      {items.map((item) => (
        <Row
          key={item.id} item={item} actions={actions} current={current} editing={editing === item.id}
          onEdit={(on) => setEditing(on ? item.id : null)}
        />
      ))}
    </ul>
  );
  return (
    <>
      {settings.source !== 'canvas' && <AddTask actions={actions} courseKey={courseKeyOf(data, settings.course)} />}
      {open.length > 0 ? list(open) : <p className="detail">Nothing to do.</p>}
      {settings.finished !== 'hide' && finished.length > 0 && (
        <details>
          <summary>Finished ({finished.length})</summary>
          {list(all ? newest : newest.slice(0, FINISHED_SHOWN))}
          {!all && finished.length > FINISHED_SHOWN && <button type="button" onClick={() => setAll(true)}>Show all</button>}
        </details>
      )}
    </>
  );
}

function AddTask({ actions, courseKey }: { actions: Actions; courseKey: string | null }) {
  const [title, setTitle] = useState('');
  const [day, setDay] = useState('');
  const [priority, setPriority] = useState<Priority>('none');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    actions.put('tasks', {
      id: crypto.randomUUID(), title: title.trim(), dueAt: endOfDay(day), priority, done: false, createdAt: new Date().toISOString(),
      // Under a course filter a task without the course would vanish as soon as it was added.
      ...(courseKey && { courseKey }),
    });
    setTitle('');
    setDay('');
    setPriority('none');
  };
  return (
    <form className="row add" onSubmit={add}>
      <input className="grow" aria-label="New task" placeholder="Add a task" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input type="date" aria-label="New task due date" value={day} onChange={(e) => setDay(e.target.value)} />
      <PrioritySelect label="New task priority" value={priority} onChange={setPriority} />
      <button type="submit" className="primary">Add</button>
    </form>
  );
}

function PrioritySelect({ label, value, onChange }: { label: string; value: Priority; onChange(p: Priority): void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as Priority)}>
      {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
    </select>
  );
}

type Own = { done?: boolean; priority?: Priority; subtasks?: Subtask[] };

/** Saves the student's own fields of an item. For Canvas work this never touches the Canvas record. */
function saveOwn(actions: Actions, item: TodoItem, change: Own) {
  if (item.kind === 'task') actions.put('tasks', { ...item.task, ...change });
  else actions.put('marks', { ...item.mark, ...change });
}

interface RowProps {
  item: TodoItem;
  actions: Actions;
  current: RefObject<WorkspaceData>;
  editing: boolean;
  onEdit(on: boolean): void;
}

function estimateText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return `about ${[hours && `${hours} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ')}, your estimate`;
}

function Row({ item, actions, current, editing, onEdit }: RowProps) {
  const priority = PRIORITIES.find((p) => p.value === item.priority);
  const { targetAt, estimate, notes } = item.plan;
  const detail = [
    targetAt && `Target ${dateText(targetAt)}`,
    // Says which date is which once there are two.
    targetAt && item.dueAt ? `Due ${item.dueText}` : item.dueText,
    item.priority !== 'none' && `${priority?.label} priority`,
    ...(item.kind === 'canvas' ? [item.course, item.status] : [item.course ?? (item.courseKey && 'Unknown course')]),
    estimate && estimateText(estimate), notes?.trim() && 'Has notes',
  ].filter(Boolean).join(' · ');
  const setSubtask = (id: string, change: Partial<Subtask> | null) => saveOwn(actions, item, {
    subtasks: item.subtasks.flatMap((s) => (s.id !== id ? [s] : change ? [{ ...s, ...change }] : [])),
  });
  return (
    <li className={item.overdue ? 'overdue' : undefined}>
      <div className="row">
        <input type="checkbox" aria-label={`Done: ${item.title}`} checked={item.ticked} onChange={(e) => saveOwn(actions, item, { done: e.target.checked })} />
        <span className="grow">
          {item.kind === 'canvas' ? <CanvasLink href={item.url}>{item.title}</CanvasLink> : item.title}
          {(item.overdue || detail) && (
            <span className="detail">{item.overdue && <span className="badge">Overdue</span>}{detail}</span>
          )}
        </span>
        <button type="button" className="quiet" aria-label={`${editing ? 'Close' : 'Edit'} ${item.title}`} aria-expanded={editing} onClick={() => onEdit(!editing)}>
          {editing ? 'Close' : 'Edit'}
        </button>
      </div>
      {editing && <Edit item={item} actions={actions} current={current} />}
      {item.subtasks.length > 0 && (
        <ul className="subtasks">
          {item.subtasks.map((s) => (
            <li key={s.id} className="row">
              <label className="grow">
                <input type="checkbox" checked={s.done} onChange={(e) => setSubtask(s.id, { done: e.target.checked })} /> {s.title}
              </label>
              {editing && <ConfirmButton className="quiet" label="Delete" name={`Delete step ${s.title}`} confirm="Click again to delete" onConfirm={() => setSubtask(s.id, null)} />}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

interface EditProps {
  item: TodoItem;
  actions: Actions;
  current: RefObject<WorkspaceData>;
}

/** Everything here saves by itself. */
function Edit({ item, actions, current }: EditProps) {
  const [step, setStep] = useState('');
  const saveTask = (change: Partial<Task>) => {
    // As it is by now. A deleted task must not come back.
    const task = current.current.personal.tasks.find((t) => t.id === item.id);
    if (task) actions.put('tasks', { ...task, ...change });
  };
  const addStep = (e: FormEvent) => {
    e.preventDefault();
    if (!step.trim()) return;
    saveOwn(actions, item, { subtasks: [...item.subtasks, { id: crypto.randomUUID(), title: step.trim(), done: false }] });
    setStep('');
  };
  return (
    <div className="edit">
      {item.kind === 'task' && (
        <>
          <TextField label="Title" value={item.title} onSave={(text) => { if (text.trim()) saveTask({ title: text.trim() }); }} />
          <DateField label="Due date" value={item.dueAt} onSave={(dueAt) => saveTask({ dueAt })} />
        </>
      )}
      <div className="field">
        Priority
        <PrioritySelect label="Priority" value={item.priority} onChange={(priority) => saveOwn(actions, item, { priority })} />
      </div>
      <Details item={item} actions={actions} current={current} />
      <form className="row" onSubmit={addStep}>
        <input className="grow" aria-label="New step" placeholder="Add a step" value={step} onChange={(e) => setStep(e.target.value)} />
        <button type="submit" className="primary">Add step</button>
      </form>
      {item.kind === 'task' && (
        <div className="row">
          <ConfirmButton label="Delete task" confirm="Click again to delete" onConfirm={() => actions.remove('tasks', item.id)} />
        </div>
      )}
    </div>
  );
}

function DateField({ label, value, onSave }: { label: string; value: string | null | undefined; onSave(iso: string | null): void }) {
  // A date input passes through impossible years while one is typed, so it keeps its own text until it is left.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="field">
      {label}
      <input
        type="date" value={draft ?? (value ? localDay(new Date(value)) : '')} onBlur={() => setDraft(null)}
        onChange={(e) => {
          setDraft(e.target.value);
          const iso = endOfDay(e.target.value);
          if (iso || !e.target.value) onSave(iso);
        }}
      />
    </label>
  );
}

/** Undefined for something that cannot be saved. */
function parseEstimate(text: string): number | null | undefined {
  if (!text.trim()) return null;
  const minutes = Number(text);
  return /^\s*\d+\s*$/.test(text) && minutes >= 1 && minutes <= 6000 ? minutes : undefined;
}

/** What is typed but not yet saved. It wins over the saved value, so an update from another page cannot replace it. */
interface Draft { notes?: string; estimate?: string }

/** The student's plan for an item, and the course of a task. */
function Details({ item, actions, current }: { item: TodoItem; actions: Actions; current: RefObject<WorkspaceData> }) {
  const errorId = useId();
  const [draft, setDraft] = useState<Draft>({});
  const unsaved = useRef(draft);

  const savePlan = (change: Plan) => {
    const { tasks, marks } = current.current.personal;
    if (item.kind === 'task') {
      const task = tasks.find((t) => t.id === item.id);
      // A deleted task must not come back.
      if (task) actions.put('tasks', { ...task, plan: { ...task.plan, ...change } });
    } else {
      const mark = marks.find((m) => m.key === item.id) ?? item.mark;
      actions.put('marks', { ...mark, plan: { ...mark.plan, ...change } });
    }
  };
  const edit = (change: Draft) => {
    unsaved.current = { ...unsaved.current, ...change };
    setDraft(unsaved.current);
  };
  const flush = (...fields: (keyof Draft)[]) => {
    const rest = { ...unsaved.current };
    const change: Plan = {};
    if (fields.includes('notes') && rest.notes !== undefined) {
      change.notes = rest.notes;
      delete rest.notes;
    }
    const minutes = rest.estimate === undefined ? undefined : parseEstimate(rest.estimate);
    if (fields.includes('estimate') && minutes !== undefined) {
      change.estimate = minutes;
      delete rest.estimate;
    }
    if (Object.keys(change).length === 0) return;
    unsaved.current = rest;
    setDraft(rest);
    savePlan(change);
  };
  const latestFlush = useRef(flush);
  latestFlush.current = flush;

  useEffect(() => {
    if (draft.notes === undefined) return;
    const timer = setTimeout(() => latestFlush.current('notes'), PAUSE);
    return () => clearTimeout(timer);
  }, [draft.notes]);
  useEffect(() => {
    const save = () => latestFlush.current('notes', 'estimate');
    const onHide = () => { if (document.visibilityState === 'hidden') save(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
      save();
    };
  }, []);

  const { targetAt, estimate, notes } = item.plan;
  const invalid = draft.estimate !== undefined && parseEstimate(draft.estimate) === undefined;
  const courses = current.current.allCanvas?.courses ?? [];
  const chooseCourse = (key: string) => {
    if (item.kind === 'task') actions.put('tasks', { ...item.task, courseKey: key || null });
  };
  return (
    <>
      {item.kind === 'task' && (
        <label className="field">
          Course
          <select value={item.courseKey ?? ''} onChange={(e) => chooseCourse(e.target.value)}>
            <option value="">No course</option>
            {courses.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            {item.courseKey && !courses.some((c) => c.key === item.courseKey) && <option value={item.courseKey}>Unknown course</option>}
          </select>
        </label>
      )}
      <DateField label="Target date" value={targetAt} onSave={(iso) => savePlan({ targetAt: iso })} />
      <label className="field">
        Estimate in minutes
        <input
          className="estimate-field" inputMode="numeric" value={draft.estimate ?? String(estimate ?? '')}
          aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined}
          onChange={(e) => edit({ estimate: e.target.value })} onBlur={() => flush('estimate')}
          onKeyDown={(e) => { if (e.key === 'Enter') flush('estimate'); }}
        />
      </label>
      {invalid && <span id={errorId} className="detail" role="alert">Use a whole number from 1 to 6000. Not saved.</span>}
      <label className="plan-notes">
        Notes
        <textarea value={draft.notes ?? notes ?? ''} onChange={(e) => edit({ notes: e.target.value })} onBlur={() => flush('notes')} />
      </label>
    </>
  );
}

export const todo: WidgetType = {
  type: 'todo',
  name: 'To-do',
  description: 'Your own tasks and Canvas assignments in one list.',
  size: { w: 6, h: 4, minW: 4, minH: 2, maxW: 12, maxH: 8 },
  options: [
    {
      key: 'source', label: 'Show', default: 'all',
      choices: [{ value: 'all', label: 'Canvas and my tasks' }, { value: 'canvas', label: 'Canvas only' }, { value: 'personal', label: 'My tasks only' }],
    },
    { key: 'sort', label: 'Sort by', default: 'due', choices: [{ value: 'due', label: 'Due date' }, { value: 'priority', label: 'Priority' }] },
    { key: 'course', label: 'Course', default: 'all', choices: todoCourseChoices },
    { key: 'finished', label: 'Finished items', default: 'show', choices: [{ value: 'show', label: 'Show' }, { value: 'hide', label: 'Hide' }] },
  ],
  View: Todo,
};
