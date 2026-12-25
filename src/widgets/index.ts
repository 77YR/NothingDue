import { assignments } from './assignments';
import { calendar } from './calendar';
import { changes } from './changes';
import { courses } from './courses';
import { focus } from './focus';
import { grades } from './grades';
import { links } from './links';
import { notes } from './notes';
import { today } from './today';
import { todo } from './todo';
import type { WidgetType } from './types';

/** Every widget the student can add. To add one, write its file and list it here. */
export const WIDGETS: WidgetType[] = [today, changes, todo, assignments, courses, calendar, notes, grades, focus, links];
