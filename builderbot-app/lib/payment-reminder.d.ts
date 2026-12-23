export const FIRMER_AFTER_DAYS: number;
export function daysOverdue(dueDate: unknown, today: unknown): number;
export function owed(invoice: { balanceDue?: number; total?: number }): number;
export function overdueInvoices<T extends { status?: string; dueDate?: string; balanceDue?: number; total?: number }>(
  invoices: T[],
  today: string
): { invoice: T; daysLate: number }[];
export type ReminderParams = {
  clientName?: string;
  clientPhone?: string;
  companyName?: string;
  ownerName?: string;
  invoiceNumber?: string;
  title?: string;
  amount?: number;
  dueDate?: string;
  daysLate?: number;
  link?: string;
};
export function paymentReminderMessage(params: ReminderParams): string;
export function reminderWhatsAppUrl(params: ReminderParams): string;
export function reminderSmsUrl(params: ReminderParams): string;
