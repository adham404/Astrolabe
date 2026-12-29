import { useViewer } from "@repo/store";

/** The moment being shown: now, plus whatever the time slider adds. */
export const simNow = () => Date.now() + useViewer.getState().offsetMs;
