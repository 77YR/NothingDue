import { assignments } from './assignments';
import { calendar } from './calendar';
import { courses } from './courses';
import { grades } from './grades';
import { notes } from './notes';
import { todo } from './todo';
import type { WidgetType } from './types';

/** Every widget the student can add. To add one, write its file and list it here. */
export const WIDGETS: WidgetType[] = [todo, assignments, courses, calendar, notes, grades];
