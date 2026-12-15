export const GOOGLE_CALLBACK_FLAG: string;
export function googleSignInEnabled(value: string | undefined | null): boolean;
export function googleRedirectUrl(origin: string, next?: string | null): string;
export function isGoogleCallback(search?: string): boolean;
export function googleNextPath(search?: string): string | null;
export function googleErrorCode(search?: string, hash?: string): "cancelled" | "failed";
export function googleErrorMessage(code: string | null | undefined): string | null;
export function isInAppBrowser(userAgent: string | null | undefined): boolean;
