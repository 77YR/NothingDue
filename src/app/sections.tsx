import type { CSSProperties, ReactNode } from 'react';

export interface Section {
  /** What follows # in the address. */
  id: string;
  name: string;
  /** For a course, which also gets its color. */
  style?: CSSProperties;
  /** Listed under it, such as the courses under Grades. */
  under?: Section[];
}

interface Props {
  title: string;
  sections: Section[];
  /** The ids of the open section, and of the one open under it. */
  current: (string | undefined)[];
  children: ReactNode;
}

/** A page with parts: the title, the list of parts, and the open one. Grades and Settings both work this way. */
export function Sections({ title, sections, current, children }: Props) {
  const links = (list: Section[]): ReactNode => list.map(({ id, name, style, under }) => [
    <a key={id} href={`#${id}`} title={name} style={style} className={style && 'course'} aria-current={current.includes(id) ? 'page' : undefined}>{name}</a>,
    under && under.length > 0 && <div key={`under ${id}`} className="under">{links(under)}</div>,
  ]);
  return (
    <div className="sections">
      <header><h1>{title}</h1></header>
      <nav aria-label={title}>{links(sections)}</nav>
      <div className="section-body">{children}</div>
    </div>
  );
}
