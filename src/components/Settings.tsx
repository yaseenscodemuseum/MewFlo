import type { Preferences } from '../../api/_lib/types.js';

type Change = (change: Partial<Preferences>) => void;

export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="chip"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export const ARCS: { value: Preferences['arc']; label: string }[] = [
  { value: 'journey', label: 'Rise and settle' },
  { value: 'build', label: 'Build up' },
  { value: 'unwind', label: 'Wind down' },
];

export const LengthSlider = ({ prefs, update }: { prefs: Preferences; update: Change }) => (
  <label className="flex items-center gap-4">
    <span className="w-24 shrink-0 font-semibold tabular-nums">{prefs.songCount} songs</span>
    <input
      type="range"
      min={5}
      max={50}
      step={5}
      value={prefs.songCount}
      onChange={(event) => update({ songCount: Number(event.target.value) })}
      className="h-11 min-w-0 flex-1 accent-bark"
      aria-label="Number of songs"
    />
  </label>
);

export const ExplicitToggle = ({ prefs, update }: { prefs: Preferences; update: Change }) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-3">
    <input
      type="checkbox"
      checked={prefs.allowExplicit}
      onChange={(event) => update({ allowExplicit: event.target.checked })}
      className="size-5 accent-bark"
    />
    <span>Allow explicit songs</span>
  </label>
);
