import type { Content } from './types';
let current: Content | null = null;
export const setContent = (c: Content): void => { current = c; };
export const getContent = (): Content => { if (!current) throw new Error('content not loaded'); return current; };
