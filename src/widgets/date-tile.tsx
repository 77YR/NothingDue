/** A small calendar page with the day a thing is due. The full date is in the text beside it. */
export function DateTile({ iso }: { iso: string | null | undefined }) {
  const date = iso ? new Date(iso) : null;
  return (
    <span className="date-tile" aria-hidden="true">
      <span>{date ? date.toLocaleDateString(undefined, { month: 'short' }) : ''}</span>
      <b>{date ? date.getDate() : '–'}</b>
    </span>
  );
}
