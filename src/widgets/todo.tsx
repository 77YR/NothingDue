import { useState, type FormEvent } from 'react';
import { CanvasLink } from './canvas-link';
import { endOfDay, localDay } from '../dates';
import type { Priority, Subtask } from '../personal-store';
import { buildTodo, PRIORITIES, type TodoItem } from '../todo';
import { ConfirmButton } from './confirm-button';
import type { Actions, WidgetProps, WidgetType } from './types';

function Todo({ data, settings, actions }: WidgetProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const { open, finished } = buildTodo(data, { source: settings.source!, sort: settings.sort! });
  const list = (items: TodoItem[]) => (
    <ul>
      {items.map((item) => (
        <Row
          key={item.id} item={item} actions={actions} editing={editing === item.id}
          onEdit={(on) => setEditing(on ? item.id : null)}
        />
      ))}
    </ul>
  );
  return (
    <>
      {settings.source !== 'canvas' && <AddTask actions={actions} />}
      {open.length > 0 ? list(open) : <p className="detail">Nothing to do.</p>}
      {finished.length > 0 && <details><summary>Finished ({finished.length})</summary>{list(finished)}</details>}
    </>
  );
}

function AddTask({ actions }: { actions: Actions }) {
  const [title, setTitle] = useState('');
  const [day, setDay] = useState('');
  const [priority, setPriority] = useState<Priority>('none');
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    actions.put('tasks', {
      id: crypto.randomUUID(), title: title.trim(), dueAt: endOfDay(day), priority, done: false, createdAt: new Date().toISOString(),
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
  editing: boolean;
  onEdit(on: boolean): void;
}

function Row({ item, actions, editing, onEdit }: RowProps) {
  const priority = PRIORITIES.find((p) => p.value === item.priority);
  const detail = [
    item.dueText, item.priority !== 'none' && `${priority?.label} priority`,
    ...(item.kind === 'canvas' ? [item.course, item.status] : []),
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
      {editing && <Edit item={item} actions={actions} onClose={() => onEdit(false)} />}
      {item.subtasks.length > 0 && (
        <ul className="subtasks">
          {item.subtasks.map((s) => (
            <li key={s.id} className="row">
              <label className="grow">
                <input type="checkbox" checked={s.done} onChange={(e) => setSubtask(s.id, { done: e.target.checked })} /> {s.title}
              </label>
              {editing && <button type="button" aria-label={`Remove step ${s.title}`} onClick={() => setSubtask(s.id, null)}>Remove</button>}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Edit({ item, actions, onClose }: { item: TodoItem; actions: Actions; onClose(): void }) {
  const [title, setTitle] = useState(item.title);
  const [day, setDay] = useState(item.dueAt ? localDay(new Date(item.dueAt)) : '');
  const [step, setStep] = useState('');
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (item.kind !== 'task' || !title.trim()) return;
    actions.put('tasks', { ...item.task, title: title.trim(), dueAt: endOfDay(day) });
    onClose();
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
        <form className="row" onSubmit={save}>
          <input className="grow" aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input type="date" aria-label="Due date" value={day} onChange={(e) => setDay(e.target.value)} />
          <button type="submit">Save</button>
        </form>
      )}
      <form className="row" onSubmit={addStep}>
        <input className="grow" aria-label="New step" placeholder="Add a step" value={step} onChange={(e) => setStep(e.target.value)} />
        <button type="submit">Add step</button>
      </form>
      <div className="row">
        <PrioritySelect label="Priority" value={item.priority} onChange={(priority) => saveOwn(actions, item, { priority })} />
        {item.kind === 'task' && (
          <ConfirmButton label="Delete task" confirm="Click again to delete" onConfirm={() => actions.remove('tasks', item.id)} />
        )}
      </div>
    </div>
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
  ],
  View: Todo,
};
