import { inject } from '@xmob/core';

export const Reviewed = inject.token.shared<() => number>('review/v1/count');
export const Target = inject.token.shared<HTMLElement>('review/v1/target');
