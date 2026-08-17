import type { Category } from '@secondeye/types';

// Matches seed data from supabase/seed/0001_seed.sql
export const fixtureCategories: Category[] = [
  { id: 'cat-eyeglasses', categoryName: 'Eyeglasses', displayOrder: 1, isActive: true },
  { id: 'cat-sunglasses', categoryName: 'Sunglasses', displayOrder: 2, isActive: true },
  { id: 'cat-computer', categoryName: 'Computer Glasses', displayOrder: 3, isActive: true },
  { id: 'cat-reading', categoryName: 'Reading Glasses', displayOrder: 4, isActive: true },
];
