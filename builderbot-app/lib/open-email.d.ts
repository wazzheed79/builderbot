export const EMAIL_APP_MISSING: string;
export const EMAIL_WAIT_MS: number;

export function emailAppDidNotOpen(state?: { hidden?: boolean; blurred?: boolean }): boolean;

export function openMailtoWithoutBlankTab(
  mailto: string,
  options?: { waitMs?: number; doc?: Document; win?: Window }
): Promise<boolean>;
