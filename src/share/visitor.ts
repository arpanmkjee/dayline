import type { Viewer } from '../env';

/** Someone who is not signed in. They see what a customer sees, but cannot write. */
export const VISITOR: Viewer = { role: 'customer', userId: '', name: '', companies: [] };
