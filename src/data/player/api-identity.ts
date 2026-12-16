/** Old sheet links ended in the player's row number. Keep the zero suffix for URL compatibility. */
export function canonicalPlayerId(id: string): string {
    return /^api-(?:\d+|sub)-[a-z0-9-]+-\d+$/.test(id) ? id.replace(/-\d+$/, "-0") : id;
}

function slug(name: string): string {
    return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Never bind a saved default or a practice record to a guess between namesakes. */
export function apiPlayerId(teamNumber: number | null, name: string, index: number, roster?: {name: string}[]): string {
    const key = slug(name);
    const team = teamNumber ?? "sub";
    if (!key || (roster && roster.filter(row => slug(row.name) === key).length > 1)) {
        return `api-unresolved-${team}-${key}-${index}`;
    }
    return `api-${team}-${key}-0`;
}
