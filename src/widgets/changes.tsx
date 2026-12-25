import { courseStyle } from '../colors';
import { localDay, relativeDay } from '../dates';
import type { ChangeRecord } from '../types';
import { CanvasLink } from './canvas-link';
import { Refresh } from './refresh';
import type { WidgetProps, WidgetType } from './types';

/**
 * Several changes of one kind to one assignment become one, from the first value to the last. They stay apart when
 * that would hide them, as when a due date was moved and then moved back.
 */
function combine(changes: ChangeRecord[]): ChangeRecord[] {
  const groups = new Map<string, ChangeRecord[]>();
  for (const change of changes) {
    const id = `${change.assignmentKey}|${change.kind}`;
    groups.set(id, [...(groups.get(id) ?? []), change]);
  }
  return [...groups.values()].flatMap((group) => {
    const first = group[0]!;
    const last = group.at(-1)!;
    const same = first.kind === 'due' && first.before && last.after
      ? Date.parse(first.before) === Date.parse(last.after) : first.before === last.after;
    return group.length > 1 && !same ? [{ ...last, before: first.before }] : group;
  }).sort((a, b) => a.at.localeCompare(b.at));
}

function describe({ kind, before, after }: ChangeRecord, now: Date): string {
  if (kind === 'new') return 'New assignment';
  if (kind === 'grade') return before === null ? `New grade: ${after}` : `Grade changed from ${before} to ${after}`;
  if (after === null) return 'Due date removed';
  // A move within one day only makes sense with the times.
  const withTime = before !== null && localDay(new Date(before)) === localDay(new Date(after));
  const date = (iso: string) => new Date(iso).toLocaleString(undefined, {
    month: 'short', day: 'numeric',
    year: new Date(iso).getFullYear() === now.getFullYear() ? undefined : 'numeric',
    ...(withTime && { hour: 'numeric', minute: '2-digit' }),
  });
  return before === null ? `Due date added: ${date(after)}` : `Due date moved from ${date(before)} to ${date(after)}`;
}

/** Newest first, under the day the extension saw them. */
function Days({ changes, data }: { changes: ChangeRecord[]; data: WidgetProps['data'] }) {
  const canvas = data.canvas!;
  const days = new Map<string, ChangeRecord[]>();
  for (const change of [...changes].reverse()) {
    const day = localDay(new Date(change.at));
    days.set(day, [...(days.get(day) ?? []), change]);
  }
  return [...days].map(([day, list]) => (
    <section key={day}>
      <h4>Seen {relativeDay(list[0]!.at, data.now)}</h4>
      <ul>
        {list.map((c) => {
          const assignment = canvas.assignments.find((a) => a.key === c.assignmentKey);
          const id = c.assignmentKey.split('|').at(-1);
          return (
            <li key={c.key} style={courseStyle(canvas, c.courseId)}>
              <CanvasLink href={`${c.origin}/courses/${c.courseId}/assignments/${id}`}>{assignment?.title ?? c.title}</CanvasLink>
              <span className="detail">{describe(c, data.now)}</span>
              <span className="detail course">{canvas.courses.find((x) => x.id === c.courseId)?.name ?? `Course ${c.courseId}`}</span>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}

function View({ data, actions }: WidgetProps) {
  const all = data.canvas?.changes ?? [];
  const seenAt = data.personal.seen.find((s) => s.id === 'changes')?.at ?? '';
  const unseen = all.filter((c) => c.at > seenAt);
  const earlier = all.filter((c) => c.at <= seenAt);
  return (
    <div className="changes">
      {all.length === 0 ? (
        <p className="detail">No changes seen yet. Changes appear here after you open a course's Grades page a second time.</p>
      ) : unseen.length === 0 ? (
        <p className="detail">Nothing new since you last looked.</p>
      ) : (
        <>
          <div className="row">
            <h3 className="grow">New since you last looked</h3>
            <button type="button" onClick={() => actions.put('seen', { id: 'changes', at: unseen.at(-1)!.at })}>Mark all as seen</button>
          </div>
          <Days changes={combine(unseen)} data={data} />
        </>
      )}
      {earlier.length > 0 && (
        <details>
          <summary>Earlier</summary>
          <Days changes={earlier} data={data} />
        </details>
      )}
      <Refresh data={data} />
    </div>
  );
}

export const changes: WidgetType = {
  type: 'changes',
  name: 'What changed',
  description: 'New assignments, moved due dates and new grades since you last looked.',
  size: { w: 4, h: 4, minW: 3, minH: 2, maxW: 12, maxH: 8 },
  options: [],
  View,
};
