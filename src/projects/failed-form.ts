import type { Image } from '../images/repository';

/**
 * A small form on the project page that had errors. The page shows it again
 * with the errors and with the text that the person typed.
 */
export interface FailedForm {
  form:
    | 'feature'
    | 'phase'
    | 'milestone'
    | 'link'
    | 'payment'
    | 'request'
    | 'approval'
    | 'problem'
    | 'testimonial'
    | `problem-${string}`
    | `scope-${string}`
    | `invoice-${string}`
    | `phase-${string}`
    | `move-${string}`
    | `comment-${string}`;
  values: Partial<Record<string, string>>;
  /** The pictures of a message that was not sent. */
  images?: Image[];
  errors: Partial<Record<string, string>>;
}
