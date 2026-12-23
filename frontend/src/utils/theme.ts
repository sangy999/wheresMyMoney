import { Theme } from '../types';

export function resolveTheme(saved: string | null): Theme {
  return saved === 'light' ? 'light' : 'dark';
}
