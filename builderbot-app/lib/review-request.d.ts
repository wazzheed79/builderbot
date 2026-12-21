export function cleanReviewUrl(value: unknown): string;
type ReviewParams = { clientName?: string; clientPhone?: string; companyName?: string; ownerName?: string; reviewUrl: string };
export function reviewRequestMessage(params: ReviewParams): string;
export function reviewWhatsAppUrl(params: ReviewParams): string;
export function reviewSmsUrl(params: ReviewParams): string;
