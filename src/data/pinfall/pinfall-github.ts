import {appendPinfallEntries, validatePinfallFile, type PinfallEntry, type PinfallFile} from "./pinfall-data";
import {githubPinfallRequest, MAX_BYTES} from "../utils/fetch-json";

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
    const user = await response.json() as {login?: string};
    if (user.login?.toLowerCase() !== "nearhart15") throw new Error("Only the repository owner can publish. Use the download option to submit scores.");
    const repository = await githubPinfallRequest("repository", token);
    if (!repository.ok) throw new Error("Could not verify access to the BLS repository.");
    const access = await repository.json() as {permissions?: {push?: boolean}};
    if (!access.permissions?.push) throw new Error("This access string cannot write to the BLS repository.");
}

export async function savePinfallEntries(token: string, entries: PinfallEntry[]): Promise<PinfallFile> {
    const read = await githubPinfallRequest("pinfall", token);
    if (!read.ok) throw new Error(`Could not read the BLS data file from GitHub (${read.status}).`);
    interface Revision {sha?: string; content?: string; encoding?: string; size?: number}
    let current = await read.json() as Revision;
    const sha = current.sha;
    if (!sha || (current.size ?? 0) > MAX_BYTES) throw new Error("Check the published pinfall file size and revision.");
    if (current.encoding === "none") {
        // Contents omits inline data over 1 MB. Read the immutable revision used for the write.
        const blob = await githubPinfallRequest("pinfall", token, "GET", undefined, sha);
        if (!blob.ok) throw new Error("Could not read the large pinfall file. Try again.");
        current = await blob.json() as Revision;
        if (current.sha !== sha) throw new Error("The pinfall revision changed. Try again.");
    }
    if (!current.content || current.encoding !== "base64") throw new Error("GitHub returned an unsupported data file.");
    const published = validatePinfallFile(JSON.parse(decodeBase64(current.content)) as unknown);
    const file = appendPinfallEntries(published, entries);
    const serialized = JSON.stringify(file) + "\n";
    if (new TextEncoder().encode(serialized).byteLength > MAX_BYTES) throw new Error("Archive older seasons before adding more scores. The site supports up to 8 MiB.");
    const write = await githubPinfallRequest("pinfall", token, "PUT", JSON.stringify({message: `Add pinfall data for week ${entries[0]?.week}`, content: encodeBase64(serialized), sha, branch: "main"}));
    if (write.status === 409) throw new Error("BLS data changed while you were working. Try saving again to check the latest revision. Your drafts are still open.");
    if (!write.ok) throw new Error(`GitHub could not save the BLS data (${write.status}). Check that this token has Contents write access to nearhart15/bls.`);
    return file;
}
