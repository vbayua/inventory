const LOCALE = 'id-ID';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses a date value. Date-only strings (yyyy-MM-dd) are read as local midnight, not UTC,
 * so they never shift to the previous day.
 */
function toDate(value: string | number | Date | null | undefined): Date | null {
    if (value === null || value === undefined || value === '') {
        return null;
    }

    const date = typeof value === 'string' && DATE_ONLY.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formats an amount as Rupiah without decimals, e.g. "Rp 1.250.000".
 */
export function formatCurrency(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === '') {
        return '-';
    }

    return Number(value).toLocaleString(LOCALE, { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

/**
 * Formats a date as "14 Des 2026".
 */
export function formatDate(value: string | number | Date | null | undefined): string {
    const date = toDate(value);

    return date ? date.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
}

/**
 * Formats a date and time as "14 Des 2026, 09.30".
 */
export function formatDateTime(value: string | number | Date | null | undefined): string {
    const date = toDate(value);

    return date ? date.toLocaleString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
}

/**
 * Formats a quantity with up to 3 decimals and its unit, e.g. "1.250,5 kg". Trailing zeros from
 * decimal columns ("10.000") are dropped.
 */
export function formatQuantity(quantity: string | number | null | undefined, unit?: string | { name: string } | null): string {
    if (quantity === null || quantity === undefined || quantity === '') {
        return '-';
    }

    const amount = Number(quantity).toLocaleString(LOCALE, { maximumFractionDigits: 3 });
    const unitName = typeof unit === 'string' ? unit : unit?.name;

    return unitName ? `${amount} ${unitName}` : amount;
}

/**
 * Whole days from today to the given date; negative once it has passed. Null when there is no date.
 */
export function daysUntil(value: string | number | Date | null | undefined): number | null {
    const date = toDate(value);

    if (!date) {
        return null;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    date.setHours(0, 0, 0, 0);

    return Math.round((date.getTime() - today.getTime()) / 86_400_000);
}
