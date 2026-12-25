import type { Words } from '../i18n';
import type { Payment } from './repository';

/** After the first payment, the choice between full and parts is made: only what is still open can be paid. */
export const isOffered = (payment: Payment, payments: Payment[]) =>
  payment.status === 'due' &&
  !payments.some(({ kind, status }) => kind !== payment.kind && status === 'paid');

/** What the agency asks for now. */
export const askedPayments = (payments: Payment[]) =>
  payments.filter((payment) => payment.asked === 1 && isOffered(payment, payments));

/** The same rule as `askedPayments`, for a query on the table `payments`. */
export const IS_ASKED = `payments.asked = 1 AND payments.status = 'due' AND NOT EXISTS (
  SELECT 1 FROM payments AS other WHERE other.project_id = payments.project_id
    AND other.kind <> payments.kind AND other.status = 'paid')`;

/** Such as "Payment: Second half". */
export const paymentTitle = (label: string, { plan }: Words) =>
  label ? `${plan.payment}: ${label}` : plan.paymentFor;
