/** Cookie for the step-by-step guide. "0" = Off; anything else (or unset) = On, so a new person sees it. */
export const GUIDE_PREF_KEY = "jags-guide";
/** Fired on window when the switch changes, so the strip appears or goes without a reload. */
export const GUIDE_CHANGED_EVENT = "jags:guide-changed";

export const isGuideOn = (value: string | undefined | null) => value !== "0";
