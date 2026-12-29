/**
 * Set by next.config.ts when both Clerk keys are present; otherwise auth features stay hidden.
 * The value is fixed at build time: set the keys before building.
 */
export const authEnabled = process.env.NEXT_PUBLIC_AUTH_ENABLED === "true";
