import { dateTimeText } from '../dates';
import type { CachedData } from '../store';
import type { WorkspaceData } from './types';

const STALE_MS = 24 * 60 * 60 * 1000;

/**
 * The current courses that can be opened, split into those whose Grades page is out of date and the rest.
 * `oldest` is the earliest of the last reads, when there is at least one.
 */
export function gradesPages(canvas: CachedData, now: Date): { stale: string[]; fresh: string[]; oldest: string | null } {
  const stale: string[] = [];
  const fresh: string[] = [];
  const times: string[] = [];
  for (const course of canvas.courses) {
    if (course.notSeenSince || course.enrollment !== 'current' || !course.canOpen) continue;
    const read = canvas.syncs
      .filter((s) => s.page === 'grades' && s.courseId === course.id)
      .map((s) => s.lastSuccessAt).filter((t) => t !== null).sort().at(-1);
    const url = `${canvas.origin}/courses/${course.id}/grades`;
    if (read) times.push(read);
    (read && now.getTime() - Date.parse(read) <= STALE_MS ? fresh : stale).push(url);
  }
  return { stale, fresh, oldest: times.sort()[0] ?? null };
}

/** Only ever called by a click. The extension itself never reads Canvas: each page is read as it loads. */
function openInBackground(urls: string[]): void {
  for (const url of urls) {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) void chrome.tabs.create({ url, active: false });
    else window.open(url, '_blank', 'noopener');
  }
}

export function Refresh({ data }: { data: WorkspaceData }) {
  if (!data.canvas) return null;
  const { stale, fresh, oldest } = gradesPages(data.canvas, data.now);
  if (stale.length === 0) {
    return (
      <p className="detail">
        {fresh.length > 0 && `All Grades pages were read in the last 24 hours. The oldest was read ${dateTimeText(oldest!)}. `}
        Open a course's Grades page to refresh it.
      </p>
    );
  }
  return (
    <div className="refresh">
      <button type="button" onClick={() => openInBackground(stale)}>
        Open {stale.length} out-of-date Grades {stale.length === 1 ? 'page' : 'pages'}
      </button>
      <p className="detail">They open in new tabs and are saved as they load. You must be signed in to Canvas.</p>
    </div>
  );
}
