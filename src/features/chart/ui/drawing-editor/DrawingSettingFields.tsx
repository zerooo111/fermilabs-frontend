/**
 * Form fields for a list of CandleFrame `DrawingSetting`s, grouped under their
 * `section` headings. Values live in `drawing.options`; a missing value shows
 * the setting's default. Every settings tab renders its tool settings with
 * this, so fields look and commit the same everywhere.
 */
import { memo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Drawing, DrawingOptionValue, DrawingSetting } from 'candleframe/core';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { NumberInput, NumberInputControl } from '@ui-sdk/react/number-input';
import { Checkbox } from '@/shared/ui/checkbox';
import { cn } from '@/lib/utils';
import {
  SECTION_HEADING,
  groupSettings,
  settingValue,
} from '@/features/chart/lib/drawing-settings';
import { ColorPicker } from './ColorPicker';
import type { DrawingEditorProps } from './types';

export const SETTING_ROW = 'flex min-h-7 items-center justify-between gap-3 text-xs text-rock/70';

/** Decimals in `step`, so typed values don't carry float noise like 0.30000000000000004. */
function stepDecimals(step: number | undefined) {
  if (!step) return 6;
  const [, fraction = ''] = String(step).split('.');
  return fraction.length;
}

interface SettingNumberInputProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  className?: string;
  /** Extra attributes for the input, such as a data hook. */
  inputProps?: Record<string, string | number>;
  onCommit: (value: number) => void;
}

const SETTING_INPUT =
  'h-7 border border-outline bg-background px-2 text-right font-mono text-xs text-rock outline-hidden focus:border-rock/40 disabled:opacity-40';

/**
 * Number box for drawing and chart settings. UI SDK NumberInput: ArrowUp and
 * ArrowDown step (Shift x10), the value is clamped to `min`..`max` and snapped
 * to `step` when committed (blur or Enter); Escape puts back the saved value.
 */
export function SettingNumberInput({
  label,
  value,
  min,
  max,
  step = 1,
  disabled,
  className,
  inputProps,
  onCommit,
}: SettingNumberInputProps) {
  const [draft, setDraft] = useState<number | null>(value);
  // Remounting drops the typed text when Escape or an empty commit reverts it.
  const [epoch, setEpoch] = useState(0);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  const revert = () => {
    setDraft(value);
    setEpoch(n => n + 1);
  };
  return (
    <NumberInput
      key={epoch}
      locale="en-US"
      value={draft}
      min={min}
      max={max}
      step={step}
      format={{ maximumFractionDigits: stepDecimals(step) }}
      disabled={disabled}
      onValueChange={next => setDraft(next)}
      onValueCommit={next => {
        if (next === null || !Number.isFinite(next)) {
          revert();
          return;
        }
        const clamped = Number(Math.min(max, Math.max(min, next)).toFixed(stepDecimals(step)));
        if (clamped !== value) onCommit(clamped);
      }}
    >
      <NumberInputControl
        aria-label={label}
        inputMode={step % 1 === 0 ? 'numeric' : 'decimal'}
        onKeyDown={e => {
          if (e.key === 'Escape') revert();
        }}
        className={cn(SETTING_INPUT, className)}
        {...inputProps}
      />
    </NumberInput>
  );
}

/** Number box that commits on blur or Enter, clamped to `min`..`max`; Escape reverts. */
export function DrawingNumberInput({
  label,
  value,
  min,
  max,
  step,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onCommit: (value: number) => void;
}) {
  return (
    <SettingNumberInput
      label={label}
      value={value}
      min={min}
      max={max}
      step={step ?? 0.000001}
      className="w-20"
      onCommit={onCommit}
    />
  );
}

interface DrawingSettingFieldProps {
  field: DrawingSetting;
  drawing: Drawing;
  update: DrawingEditorProps['update'];
}

/** One setting's row: label and control. */
export function DrawingSettingField({ field, drawing, update }: DrawingSettingFieldProps) {
  const value = settingValue(drawing, field);
  const set = (next: DrawingOptionValue) => update({ options: { [field.key]: next } });

  if (field.kind === 'boolean') {
    return (
      <label className={cn(SETTING_ROW, 'cursor-pointer justify-start hover:text-rock')}>
        <Checkbox checked={value === true} onCheckedChange={set} />
        {field.label}
      </label>
    );
  }
  if (field.kind === 'select') {
    return (
      <div className={SETTING_ROW}>
        <span>{field.label}</span>
        <Select items={field.choices} value={String(value)} onValueChange={set}>
          <SelectTrigger size="sm" aria-label={field.label} className="h-7 min-w-28 px-2 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {field.choices.map(choice => (
              <SelectItem key={choice.value} value={choice.value} className="text-xs">
                {choice.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }
  if (field.kind === 'color') {
    // A blank default follows the drawing's color until a color is picked;
    // the reset button goes back to following it.
    const follows = field.default === '';
    return (
      <div className={SETTING_ROW}>
        <span>{field.label}</span>
        <span className="flex items-center">
          {follows && value !== '' && (
            <button
              type="button"
              aria-label={`${field.label}: use drawing color`}
              title="Use drawing color"
              onClick={() => set('')}
              className="inline-flex size-7 items-center justify-center text-rock/40 transition-colors hover:bg-rock/10 hover:text-rock focus-visible:outline-solid focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-amber-200"
            >
              <RotateCcw className="size-3" strokeWidth={1.75} />
            </button>
          )}
          <ColorPicker
            label={field.label}
            value={String(value) || drawing.style.color}
            onChange={set}
          />
        </span>
      </div>
    );
  }
  return (
    <div className={SETTING_ROW}>
      <span>{field.label}</span>
      <DrawingNumberInput
        label={field.label}
        value={Number(value)}
        min={field.min}
        max={field.max}
        step={field.step}
        onCommit={set}
      />
    </div>
  );
}

interface DrawingSettingFieldsProps {
  fields: readonly DrawingSetting[];
  drawing: Drawing;
  update: DrawingEditorProps['update'];
  /** Hide section headings, for a tab that is itself one section. */
  flat?: boolean;
}

function DrawingSettingFieldsComponent({
  fields,
  drawing,
  update,
  flat,
}: DrawingSettingFieldsProps) {
  return (
    <div className="flex flex-col gap-3">
      {groupSettings(fields).map(({ section, fields: group }, i) => (
        <fieldset key={`${section ?? ''}-${i}`} className="flex flex-col gap-0.5">
          {!flat && section && <legend className={cn(SECTION_HEADING, 'mb-1')}>{section}</legend>}
          {group.map(field => (
            <DrawingSettingField key={field.key} field={field} drawing={drawing} update={update} />
          ))}
        </fieldset>
      ))}
    </div>
  );
}

export const DrawingSettingFields = memo(DrawingSettingFieldsComponent);
