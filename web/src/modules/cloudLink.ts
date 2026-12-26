import { MODULES } from 'virtual:modules';
import type { CloudLink } from './Module';

export const cloudLinks = (): readonly CloudLink[] => MODULES.flatMap((module) => (module.cloudLink === null ? [] : [module.cloudLink]));

export const cloudLink = (service: string): CloudLink | null => cloudLinks().find((it) => it.service === service) ?? null;
