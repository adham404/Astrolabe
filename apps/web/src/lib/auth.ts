/**
 * Clerk throws without a publishable key, so auth features switch off until one is set.
 * NEXT_PUBLIC_ values are fixed at build time: set the key before building.
 */
export const authEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
