/** Where this browser keeps the step-by-step guide's On/Off choice. */
export const GUIDE_MODE_STORAGE_KEY = "qmp-guide-mode";

/** The guide is On only for the exact word "on": nothing saved, or anything unexpected, means Off. */
export const parseGuideMode = (raw: string | null | undefined): boolean => raw === "on";

export const serializeGuideMode = (on: boolean): string => (on ? "on" : "off");
