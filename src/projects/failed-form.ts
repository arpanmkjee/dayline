/**
 * A small form on the project page that had errors. The page shows it again
 * with the errors and with the text that the person typed.
 */
export interface FailedForm {
  form:
    | 'feature'
    | 'milestone'
    | 'link'
    | 'payment'
    | 'request'
    | `move-${string}`
    | `comment-${string}`;
  values: Partial<Record<string, string>>;
  errors: Partial<Record<string, string>>;
}
