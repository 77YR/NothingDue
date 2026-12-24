import type { CourseFields, Enrollment } from '../types';
import { asId, text } from './page-data';
import { PageRejected, type PageReader } from './reader';

/** Canvas leaves out a table that would be empty. A course in two tables counts for the first. */
const TABLES: [selector: string, enrollment: Enrollment][] = [
  ['#my_courses_table', 'current'],
  ['#future_enrollments_table', 'future'],
  ['#past_enrollments_table', 'past'],
];

export const coursesReader: PageReader = {
  page: 'courses',
  path: /^\/courses\/?$/,
  read({ doc, userId }) {
    const courses = new Map<string, CourseFields>();
    let tables = 0;
    for (const [selector, enrollment] of TABLES) {
      const table = doc.querySelector(selector);
      if (!table) continue;
      tables++;
      for (const row of table.querySelectorAll('tr.course-list-table-row')) {
        const course = readRow(row, enrollment);
        if (!courses.has(course.id)) courses.set(course.id, course);
      }
    }
    if (tables === 0) throw new PageRejected();
    return { page: 'courses', userId, courses: [...courses.values()] };
  },
};

function readRow(row: Element, enrollment: Enrollment): CourseFields {
  const title = row.querySelector('.course-list-course-title-column');
  // Courses the student cannot open yet have no link, but the star column still has the id.
  const href = title?.querySelector('a[href]')?.getAttribute('href') ?? null;
  const id = href === null
    ? asId(row.querySelector('[data-course-id]')?.getAttribute('data-course-id'))
    : (/\/courses\/(\d+)/.exec(href)?.[1] ?? null);
  const name = text(title?.querySelector('.name'));
  if (!id || !name) throw new PageRejected();
  return { id, name, term: text(row.querySelector('.course-list-term-column')) || null, enrollment, canOpen: href !== null };
}
