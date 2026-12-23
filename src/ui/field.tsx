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
  autocomplete?: string;
  inputmode?: 'numeric';
  /** Options, for a select field. */
  children?: Child;
}

/** A label, its control and its error, tied together for screen readers. */
export const Field = ({ label, error, rows, children, value, ...control }: FieldProps) => {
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
