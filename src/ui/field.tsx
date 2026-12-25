import type { Child } from 'hono/jsx';

interface FieldProps {
  label: string;
  name: string;
  error?: string;
  value?: string;
  type?: string;
  class?: string;
  required?: boolean;
  maxlength?: number;
  min?: number;
  max?: number;
  rows?: number;
  hint?: string;
  autocomplete?: string;
  inputmode?: 'numeric' | 'decimal';
  /** Options, for a select field. */
  children?: Child;
}

interface CheckboxProps {
  label: string;
  name: string;
  checked: boolean;
  value?: string;
  /** What happens when the box is checked. */
  hint?: string;
}

export const Checkbox = ({ label, name, checked, value = 'on', hint }: CheckboxProps) => (
  <label class="check">
    <input type="checkbox" name={name} value={value} checked={checked} />
    <span>
      <strong>{label}</strong>
      {hint && <small>{hint}</small>}
    </span>
  </label>
);

/** A label, its control and its error, tied together for screen readers. */
export const Field = ({ label, error, rows, hint, children, value, ...control }: FieldProps) => {
  const errorId = `${control.name}-error`;
  const shared = {
    ...control,
    class: `input ${control.class ?? ''}`.trim(),
    ...(error ? { 'aria-invalid': 'true' as const, 'aria-describedby': errorId } : {}),
  };
  return (
    <div class="field">
      {/* biome-ignore lint/a11y/noLabelWithoutControl: the control is one of the three below. */}
      <label>
        <span>{label}</span>
        {hint && <small>{hint}</small>}
        {children ? (
          <select {...shared}>{children}</select>
        ) : rows ? (
          <textarea {...shared} rows={rows}>
            {value}
          </textarea>
        ) : (
          <input {...shared} value={value} />
        )}
      </label>
      {error && (
        <p id={errorId} class="error">
          {error}
        </p>
      )}
    </div>
  );
};
