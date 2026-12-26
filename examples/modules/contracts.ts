import { InjectionToken } from '@xmob/core/di';
import type { Signal } from '@xmob/core/signals';

export const Reviewed = InjectionToken.shared<Signal<number>>('review/v1/count');
export const Target = InjectionToken.shared<HTMLElement>('review/v1/target');
