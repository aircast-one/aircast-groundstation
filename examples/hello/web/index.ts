import { Module } from '@/modules/Module';
import { HelloBanner } from './HelloBanner';

export const module = Module({ name: 'hello', Banner: HelloBanner });
