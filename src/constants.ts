/**
 * Shared domain constants across frontend and backend.
 */

export const UG_DEPARTMENTS = [
  'B.Sc IT',
  'B.Sc CS',
  'B.Sc CSDA',
  'B.Sc AIML',
  'B.Sc CSHM',
  'B.Com CA',
  'B.Com PA',
  'B.Com',
  'BBA CA',
] as const;

export const PG_DEPARTMENTS = ['MBA', 'M.Sc', 'M.COM'] as const;

export const STAFF_EXTRA_DEPARTMENTS = [
  'B.Com IT',
  'Catering',
  'Library Administration',
] as const;

export const STAFF_SELECTABLE_DEPARTMENTS = [
  'B.Sc CSDA',
  'B.Sc IT',
  'B.Sc AIML',
  'B.Sc CS',
  'B.Sc CSHM',
  'B.Com CA',
  'B.Com PA',
  'B.Com IT',
  'B.Com',
  'BBA CA',
  'Catering',
  'MBA',
  'M.Sc',
  'M.COM',
] as const;

export const ALL_VALID_DEPARTMENTS: readonly string[] = Array.from(
  new Set([
    ...UG_DEPARTMENTS,
    ...PG_DEPARTMENTS,
    ...STAFF_EXTRA_DEPARTMENTS,
  ])
);

export const BOOK_CATEGORIES = [
  'Tamil',
  'English',
  'Mathematics',
  'Computer',
  'Commerce',
  'Science',
  'History',
  'Economics',
] as const;

export const MAX_BORROW_DAYS = 15;
export const DAILY_OVERDUE_FINE_INR = 5;

export const DEFAULT_BOOK_COVER =
  'https://images.unsplash.com/photo-1543002588-bfa74002ed7e?w=200';
export const DEFAULT_PROFILE_PHOTO =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150';
