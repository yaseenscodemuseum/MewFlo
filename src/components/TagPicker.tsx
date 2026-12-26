import { useEffect, useId, useState } from 'react';
import { Plus, X } from 'lucide-react';

interface Props {
  label: string;
  placeholder: string;
  values: string[];
  max: number;
  onChange: (values: string[]) => void;
  /** Always-visible choices. */
  presets?: string[];
  /** Live suggestions for what has been typed. */
  suggest?: (term: string, signal: AbortSignal) => Promise<string[]>;
}

export const TagPicker = ({ label, placeholder, values, max, onChange, presets = [], suggest }: Props) => {
  const id = useId();
  const [text, setText] = useState('');
  const [found, setFound] = useState<string[]>([]);
  const full = values.length >= max;

  useEffect(() => {
    setFound([]);
    const term = text.trim();
    if (!suggest || term.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      suggest(term, controller.signal).then(
        (results) => !controller.signal.aborted && setFound(results),
        () => {}, // Suggestions are a convenience; typing still works.
      );
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, suggest]);

  const has = (value: string) => values.some((v) => v.toLowerCase() === value.toLowerCase());
  const add = (value: string) => {
    const clean = value.trim();
    if (clean && !full && !has(clean)) onChange([...values, clean]);
    setText('');
  };
  const remove = (value: string) => onChange(values.filter((v) => v !== value));
  const custom = values.filter((v) => !presets.includes(v));

  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add(text);
        }}
      >
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <input
          id={id}
          className="field"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={full ? `That's the limit of ${max}` : placeholder}
          disabled={full}
          autoComplete="off"
          maxLength={150}
        />
        <button type="submit" className="btn-bark" disabled={!text.trim() || full}>
          Add
        </button>
      </form>

      {found.length > 0 && (
        <ul className="mt-2 overflow-hidden rounded-2xl bg-white/55" aria-label="Suggestions">
          {found.map((option) => (
            <li key={option}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left text-bark-deep hover:bg-white/60"
                onClick={() => add(option)}
              >
                <Plus size={16} className="shrink-0" aria-hidden="true" />
                <span className="min-w-0 truncate">{option}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {custom.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {custom.map((value) => (
            <li key={value} className="flex min-h-10 max-w-full items-center rounded-full bg-bark pl-4 text-cream-soft">
              <span className="truncate">{value}</span>
              <button type="button" onClick={() => remove(value)} aria-label={`Remove ${value}`} className="p-3">
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {presets.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              className="chip disabled:opacity-45"
              aria-pressed={values.includes(preset)}
              disabled={full && !values.includes(preset)}
              onClick={() => (values.includes(preset) ? remove(preset) : add(preset))}
            >
              {preset}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
