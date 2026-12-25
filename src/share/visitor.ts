import type { Viewer } from '../env';

/**
 * Someone who is not signed in. They see what a customer sees, but cannot
 * write. Their page follows the language of the browser, not the one here.
 */
export const VISITOR: Viewer = {
  role: 'customer',
  userId: '',
  name: '',
  language: 'en',
  companies: [],
};
