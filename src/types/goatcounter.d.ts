// The parts of GoatCounter's count.js (https://gc.zgo.at/count.js) that Plyback uses.
export {};

declare global {
  interface GoatCounterCount {
    path?: string;
    title?: string;
    referrer?: string;
    event?: boolean;
  }

  interface Window {
    goatcounter?: {
      count?: (vars: GoatCounterCount) => void;
      no_onload?: boolean;
      allow_local?: boolean;
    };
  }
}
