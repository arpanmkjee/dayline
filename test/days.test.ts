import { describe, expect, it } from 'vitest';
import {
  dateOfDay,
  dayOfDate,
  describePosition,
  formatDate,
  isDate,
  todayIn,
} from '../src/projects/days';

const SCHEDULE = { startDate: '2027-01-06', dayCount: 21 };

describe('project days', () => {
  it('counts the start date as day 1', () => {
    expect(dayOfDate('2027-01-06', '2027-01-06')).toBe(1);
    expect(dayOfDate('2027-01-06', '2027-01-19')).toBe(14);
    expect(dateOfDay('2027-01-06', 21)).toBe('2027-01-26');
  });

  it('counts across a change to summer time and a leap day', () => {
    expect(dayOfDate('2027-03-27', '2027-03-29')).toBe(3);
    expect(dayOfDate('2028-02-28', '2028-03-01')).toBe(3);
  });

  it.each([
    ['2027-01-05', 'Starts Wed, Jan 6'],
    ['2027-01-06', 'Day 1 of 21'],
    ['2027-01-26', 'Day 21 of 21'],
    ['2027-01-27', 'Day 22, planned 21'],
  ])('describes the position on %s', (today, text) => {
    expect(describePosition({ ...SCHEDULE, finishedOn: null }, today)).toBe(text);
  });

  it('is finished only when the agency says so', () => {
    const finished = { ...SCHEDULE, finishedOn: '2027-01-25' };
    expect(describePosition(finished, '2027-01-26')).toBe('Finished Mon, Jan 25');
  });

  it('names the month when there is no end date', () => {
    const support = { startDate: '2027-01-06', dayCount: null, finishedOn: null };
    expect(describePosition(support, '2027-01-05')).toBe('Starts Wed, Jan 6');
    expect(describePosition(support, '2028-03-19')).toBe('March 2028');
    expect(describePosition({ ...support, archivedOn: '2027-05-02' }, '2028-03-19')).toBe(
      'May 2027',
    );
  });

  it('shows the year only for a date that is far away', () => {
    expect(formatDate('2027-01-06', undefined, '2027-06-30')).toBe('Wed, Jan 6');
    expect(formatDate('2027-01-06', undefined, '2028-01-06')).toBe('Wed, Jan 6, 2027');
  });

  it('uses the date at the agency', () => {
    const lateEvening = new Date('2027-01-19T23:30:00Z');
    expect(todayIn('UTC', lateEvening)).toBe('2027-01-19');
    expect(todayIn('Asia/Kolkata', lateEvening)).toBe('2027-01-20');
    expect(todayIn('America/New_York', new Date('2027-01-19T02:00:00Z'))).toBe('2027-01-18');
  });

  it.each(['2027-02-31', '2027-13-01', '27-01-01', '', 'tomorrow'])('refuses "%s"', (value) => {
    expect(isDate(value)).toBe(false);
  });
});
