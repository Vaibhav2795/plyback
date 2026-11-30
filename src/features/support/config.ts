export const KOFI_USERNAME = process.env.NEXT_PUBLIC_KOFI || '';
export const KOFI_URL = KOFI_USERNAME ? `https://ko-fi.com/${encodeURIComponent(KOFI_USERNAME)}` : '';
