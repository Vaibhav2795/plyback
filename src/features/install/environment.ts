// What this browser can do about installing. Browser-only: call from effects or handlers.

/** Already running as an installed app. */
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone, iPod, or an iPad (which reports itself as a touch Mac). */
export const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Browsers built into other apps, which cannot install web apps. */
export const isInAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|LinkedInApp|Snapchat|Line\/|; wv\)/i.test(navigator.userAgent);

/** A phone-sized screen or a touch-first device. */
export const isMobile = () => matchMedia('(max-width: 600px)').matches || matchMedia('(pointer: coarse)').matches;
