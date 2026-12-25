import type { Box, PlacedWidget } from '../personal-store';
import type { WidgetType, WorkspaceData } from '../widgets/types';
import { Segments } from '../widgets/segments';
import { choicesOf, settingsFor, type Position } from './layout';

interface Props {
  widget: PlacedWidget;
  type: WidgetType | undefined;
  data: WorkspaceData;
  position: Position;
  onNudge(by: Partial<Box>): void;
  onRemove(): void;
  onSetting(key: string, value: string): void;
}

/** A widget's settings, size and Remove button. Shown in its menu and on the Settings page. */
export function WidgetFields({ widget, type, data, position, onNudge, onRemove, onSetting }: Props) {
  const settings = type ? settingsFor(widget, type, data) : {};
  const link = type?.link?.(settings);
  return (
    <>
      {type?.options.filter((o) => !o.inWidget).map((option) => (option.buttons ? (
        <div key={option.key} className="field">
          {option.label}
          <Segments label={option.label} value={settings[option.key]!} choices={choicesOf(option, data)} onChange={(value) => onSetting(option.key, value)} />
        </div>
      ) : (
        <label key={option.key} className="field">
          {option.label}
          <select value={settings[option.key]} onChange={(e) => onSetting(option.key, e.target.value)}>
            {choicesOf(option, data).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
      )))}
      {link && <a className="button" href={link.href}>{link.label}</a>}
      <Stepper label="Width" value={position.w} min={position.minW} max={position.maxW} onStep={(w) => onNudge({ w })} />
      <Stepper label="Height" value={position.h} min={position.minH} max={position.maxH} onStep={(h) => onNudge({ h })} />
      <button type="button" aria-label={`Remove ${type?.name ?? 'Unknown widget'}`} onClick={onRemove}>Remove widget</button>
    </>
  );
}

function Stepper({ label, value, min, max, onStep }: { label: string; value: number; min: number; max: number; onStep(by: number): void }) {
  return (
    <div className="field">
      {label}
      <span className="stepper">
        <button type="button" aria-label={`Decrease ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onStep(-1)}>−</button>
        <output>{value}</output>
        <button type="button" aria-label={`Increase ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onStep(1)}>+</button>
      </span>
    </div>
  );
}
