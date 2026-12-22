/** A result date is a calendar date, never the time the import or page ran. */
export function normalizeResultsDate(value: string | null | undefined): string | null {
    if (!value) return null;
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
    if (!iso && !us) return null;
    const year = Number(iso?.[1] ?? us?.[3]);
    const month = Number(iso?.[2] ?? us?.[1]);
    const day = Number(iso?.[3] ?? us?.[2]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
