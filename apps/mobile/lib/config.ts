const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";

export const CATALOG_URL = `${API_URL.replace(/\/$/, "")}/api/debris`;
export const CLERK_KEY = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
export const authEnabled = CLERK_KEY !== "";
