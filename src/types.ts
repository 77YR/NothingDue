export type PageKind = 'courses' | 'grades';

/** Which list on the Courses page the course is in. */
export type Enrollment = 'current' | 'future' | 'past';

export interface CourseFields {
  id: string;
  name: string;
  term: string | null;
  enrollment: Enrollment;
  /** False when Canvas shows the course without a link, as it does before the term starts. */
  canOpen: boolean;
}

/** Status exactly as the Grades page shows it. `graded` does not imply `submitted`. */
export interface SubmissionStatus {
  submitted: boolean;
  state: string;
  late: boolean;
  missing: boolean;
  excused: boolean;
}

/** The student's grade as the Grades page gives it. "What-if" scores are never read. */
export interface Grade {
  /** Null when there is no score, or none the page shows. Never zero for a missing score. */
  score: number | null;
  pointsPossible: number | null;
  /** The instructor has not posted the grade. */
  hidden: boolean;
  /** What Canvas shows in place of a number, such as a letter grade. */
  text: string | null;
}

/** The kind of work an assignment belongs to, such as Homework, with the course's rules for it. */
export interface AssignmentGroup {
  name: string;
  /** Percent of the course grade. Null when the course does not weight its groups. */
  weight: number | null;
  dropLowest: number;
  dropHighest: number;
  /** Assignment ids. */
  neverDrop: string[];
}

export interface AssignmentFields {
  id: string;
  title: string;
  /** ISO timestamp, null when Canvas says there is none, undefined when the page did not say. */
  dueAt: string | null | undefined;
  status: SubmissionStatus;
  /** Undefined when the page did not say, or was read before scores were saved. */
  grade?: Grade | undefined;
  /** Undefined when the page did not say, or was read before groups were saved. */
  group?: AssignmentGroup | undefined;
  /** The instructor left it out of the course grade. */
  omitted?: boolean | undefined;
}

export interface CoursesRead {
  page: 'courses';
  userId: string;
  courses: CourseFields[];
}

export interface GradesRead {
  page: 'grades';
  userId: string;
  courseId: string;
  /** Grading period shown on the page, or null when it lists the whole course. */
  gradingPeriodId: string | null;
  assignments: AssignmentFields[];
}

export type PageRead = CoursesRead | GradesRead;

export type ReadFailure = 'page-not-recognized' | 'not-own-grades';

export type ReadResult =
  | { ok: true; read: PageRead }
  | { ok: false; page: PageKind; courseId: string | null; userId: string | null; reason: ReadFailure };

/** Bookkeeping kept next to every Canvas-owned record. */
interface Tracking {
  key: string;
  origin: string;
  userId: string;
  readAt: string;
  /** Set when a later, comparable read no longer listed the record. */
  notSeenSince: string | null;
}

export interface CourseRecord extends CourseFields, Tracking {}

export interface AssignmentRecord extends AssignmentFields, Tracking {
  courseId: string;
  gradingPeriodId: string | null;
}

export interface SyncRecord {
  key: string;
  origin: string;
  userId: string;
  page: PageKind;
  courseId: string | null;
  lastAttemptAt: string;
  lastSuccessAt: string | null;
  lastFailure: ReadFailure | null;
}

/** Something that was different when a Grades page was read again. Never made for the first read of a course. */
export interface ChangeRecord {
  /** `<assignment key>|<at>|<kind>` */
  key: string;
  origin: string;
  userId: string;
  courseId: string;
  /** The `key` of the AssignmentRecord. */
  assignmentKey: string;
  title: string;
  at: string;
  kind: 'new' | 'due' | 'grade';
  /** The due date or the grade as text, as it was. Null when there was none. Always null for `new`. */
  before: string | null;
  after: string | null;
}
