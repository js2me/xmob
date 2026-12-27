import { InjectionToken } from '@xmob/core';

export const Reviewed = InjectionToken.shared<() => number>('review/v1/count');
export const Target = InjectionToken.shared<HTMLElement>('review/v1/target');
