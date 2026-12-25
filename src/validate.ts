import type { AssignmentFields, AssignmentGroup, CourseFields, Enrollment, Grade, ReadFailure, ReadResult } from './types';

const FAILURES: ReadFailure[] = ['page-not-recognized', 'not-own-grades'];

const ENROLLMENTS: Enrollment[] = ['current', 'future', 'past'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null;
export const isId = (v: unknown): v is string => typeof v === 'string' && /^\d+$/.test(v);
const isIdOrNull = (v: unknown): v is string | null => v === null || isId(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 2000;
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isDueDate = (v: unknown): v is string | null | undefined =>
  v === null || v === undefined || (typeof v === 'string' && !Number.isNaN(Date.parse(v)));

const isNumberOrNull = (v: unknown): v is number | null => v === null || Number.isFinite(v);
const isGrade = (v: unknown): v is Grade =>
  isObj(v) && isNumberOrNull(v.score) && isNumberOrNull(v.pointsPossible) && isBool(v.hidden)
  && (v.text === null || (isText(v.text) && v.text.length <= 100));

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const isGroup = (v: unknown): v is AssignmentGroup =>
  isObj(v) && isText(v.name) && v.name.length <= 200 && isNumberOrNull(v.weight) && isCount(v.dropLowest) && isCount(v.dropHighest)
  && Array.isArray(v.neverDrop) && v.neverDrop.every(isId);

/** Checks a message from a web page's process and copies only the known fields. */
export function parseReadResult(message: unknown): ReadResult | null {
  if (!isObj(message)) return null;
  if (message.ok === false) {
    const { page, courseId, userId, reason } = message;
    if ((page !== 'courses' && page !== 'grades') || !isIdOrNull(courseId) || !isIdOrNull(userId)) return null;
    if (!FAILURES.includes(reason as ReadFailure)) return null;
    return { ok: false, page, courseId, userId, reason: reason as ReadFailure };
  }
  const read = message.read;
  if (message.ok !== true || !isObj(read) || !isId(read.userId)) return null;
  const { userId } = read;
  if (read.page === 'courses') {
    const courses = parseList(read.courses, parseCourse);
    return courses && { ok: true, read: { page: 'courses', userId, courses } };
  }
  if (read.page === 'grades' && isId(read.courseId) && isIdOrNull(read.gradingPeriodId)) {
    const { courseId, gradingPeriodId } = read;
    const assignments = parseList(read.assignments, parseAssignment);
    return assignments && { ok: true, read: { page: 'grades', userId, courseId, gradingPeriodId, assignments } };
  }
  return null;
}

function parseList<T extends { id: string }>(value: unknown, parse: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value)) return null;
  const items = value.map(parse);
  if (items.some((i) => i === null)) return null;
  const list = items as T[];
  return new Set(list.map((i) => i.id)).size === list.length ? list : null;
}

function parseCourse(v: unknown): CourseFields | null {
  if (!isObj(v) || !isId(v.id) || !isText(v.name) || !(v.term === null || isText(v.term))) return null;
  if (!ENROLLMENTS.includes(v.enrollment as Enrollment) || !isBool(v.canOpen)) return null;
  return { id: v.id, name: v.name, term: v.term, enrollment: v.enrollment as Enrollment, canOpen: v.canOpen };
}

function parseAssignment(v: unknown): AssignmentFields | null {
  if (!isObj(v) || !isId(v.id) || !isText(v.title) || !isDueDate(v.dueAt) || !isObj(v.status)) return null;
  const { submitted, state, late, missing, excused } = v.status;
  if (!isText(state) || !isBool(submitted) || !isBool(late) || !isBool(missing) || !isBool(excused)) return null;
  if (v.grade !== undefined && !isGrade(v.grade)) return null;
  if (v.group !== undefined && !isGroup(v.group)) return null;
  if (v.omitted !== undefined && !isBool(v.omitted)) return null;
  const { group: g, omitted } = v;
  const group = g && { name: g.name, weight: g.weight, dropLowest: g.dropLowest, dropHighest: g.dropHighest, neverDrop: g.neverDrop };
  const grade = v.grade && { score: v.grade.score, pointsPossible: v.grade.pointsPossible, hidden: v.grade.hidden, text: v.grade.text };
  return { id: v.id, title: v.title, dueAt: v.dueAt, status: { submitted, state, late, missing, excused }, grade, group, omitted };
}
