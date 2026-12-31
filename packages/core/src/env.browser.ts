// Use a numeric guard that bundlers can replace and minify.
export const DEV = process.env.NODE_ENV === 'production' ? 0 : 1;
