import { inject } from '@xmob/core';

export const Clicks = inject.token.shared<() => number>('clicks/v1/count');
export const Target = inject.token.shared<HTMLElement>('clicks/v1/target');
