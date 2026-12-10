import {appendPinfallEntries, validatePinfallFile, type PinfallEntry, type PinfallFile} from "./pinfall-data";
import {githubPinfallRequest} from "../utils/fetch-json";

function encodeBase64(text: string): string {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
    return btoa(binary);
}

function decodeBase64(text: string): string {
    const binary = atob(text.replace(/\s/g, ""));
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
}

export async function verifyPinfallToken(token: string): Promise<void> {
    const response = await githubPinfallRequest("user", token);
    if (!response.ok) throw new Error("GitHub did not accept this access string. Check the token and try again.");
    const repository = await githubPinfallRequest("repository", token);
    if (!repository.ok) throw new Error("Could not verify access to the BLS repository.");
    const access = await repository.json() as {permissions?: {push?: boolean}};
    if (!access.permissions?.push) throw new Error("This access string cannot write to the BLS repository.");
}

export async function savePinfallEntries(token: string, entries: PinfallEntry[]): Promise<PinfallFile> {
    const read = await githubPinfallRequest("pinfall", token);
    if (!read.ok) throw new Error(`Could not read the BLS data file from GitHub (${read.status}).`);
    const current = await read.json() as {sha?: string; content?: string; encoding?: string};
    if (!current.sha || !current.content || current.encoding !== "base64") throw new Error("GitHub returned an unsupported data file.");
    const published = validatePinfallFile(JSON.parse(decodeBase64(current.content)) as unknown);
    const file = appendPinfallEntries(published, entries);
    const write = await githubPinfallRequest("pinfall", token, "PUT", JSON.stringify({message: `Add pinfall data for week ${entries[0]?.week}`, content: encodeBase64(JSON.stringify(file, null, 2) + "\n"), sha: current.sha, branch: "main"}));
    if (write.status === 409) throw new Error("BLS data changed while you were working. Reload the page and review before saving again.");
    if (!write.ok) throw new Error(`GitHub could not save the BLS data (${write.status}). Check that this token has Contents write access to nearhart15/bls.`);
    return file;
}
