// Browser bundlers substitute this expression before the module runs.
// Numeric guards are smaller after minification in production.
export const DEV = process.env.NODE_ENV === 'production' ? 0 : 1;
