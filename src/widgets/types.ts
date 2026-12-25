import type { ComponentType } from 'react';
import type { PersonalData, PersonalStore } from '../personal-store';
import type { CachedData } from '../store';

export interface WorkspaceData {
  /** Null until a Canvas page has been read. Without the courses the student hid. */
  canvas: CachedData | null;
  /** The same with hidden courses, for grades and for naming the course of the student's own records. */
  allCanvas: CachedData | null;
  personal: PersonalData;
  now: Date;
}

/** Save or delete the student's own records. Failures are shown by the workspace. */
export interface Actions {
  put<S extends PersonalStore>(store: S, record: PersonalData[S][number]): void;
  remove(store: PersonalStore, key: string): void;
}

export interface Choice {
  value: string;
  label: string;
}

/** A setting is a choice from a list, so one form serves every widget. */
export interface WidgetOption {
  key: string;
  label: string;
  /** A function when the choices depend on saved data, such as the list of courses. */
  choices: Choice[] | ((data: WorkspaceData) => Choice[]);
  default: string;
  /** The widget shows its own control for this, so it is left out of the widget's menu. */
  inWidget?: boolean;
  /** Shows a few choices as buttons in place of a list. */
  buttons?: boolean;
}

export interface WidgetProps {
  data: WorkspaceData;
  /** Has a valid value for every option of the widget. */
  settings: Record<string, string>;
  actions: Actions;
  onSetting(key: string, value: string): void;
}

export interface WidgetType {
  type: string;
  name: string;
  /** One line for the list of widgets to add. */
  description: string;
  /** A link in the widget's menu, such as to its part of the Settings page. */
  link?(settings: Record<string, string>): { label: string; href: string };
  /** In columns and rows. The grid has 12 columns in a wide window. */
  size: { w: number; h: number; minW: number; minH: number; maxW: number; maxH: number };
  options: WidgetOption[];
  View: ComponentType<WidgetProps>;
}
