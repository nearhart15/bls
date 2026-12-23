/*
 * Copyright (c) 2025. Bindul Bhowmik
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

const positiveConfig = (value: string | undefined, fallback: number) => {
    const n = Number(value);
    return Number.isSafeInteger(n) && n > 0 ? n : fallback;
};
const DEFAULT_TTL = positiveConfig(import.meta.env.VITE_CACHE_DEFAULT_TTL, 900000);
const DEFAULT_MAX_CACHE_PER_CATEGORY = positiveConfig(import.meta.env.VITE_CACHE_MAX_ENTRY_PER_CATEGORY, 50);
const dataDeadlines = new WeakMap<object, number>();
export function inheritDataExpiry<T extends object>(data: T, sources: object[]): T {
    const deadlines = sources.map(source => dataDeadlines.get(source)).filter((value): value is number => value != null);
    if (deadlines.length) dataDeadlines.set(data, Math.min(...deadlines));
    return data;
}
export const SINGLE_ENTRY_CATEGORY_KEY = "SINGLE_DEFAULT";

export interface CacheEntry {
    data: object;
    lastFetched: number;
    ttl: number;
}

export class Cache {
    private generation = 0;
    get version() { return this.generation; }
    cache = new Map<string, Map<string, CacheEntry>>();
    private inFlight = new Map<string, Map<string, Promise<object>>>();

    // Rendering a cached route should never mutate the cache.
    peek(category: string, key: string = SINGLE_ENTRY_CATEGORY_KEY) {
        const entries = this.cache.get(category);
        return entries ? this.getEntryWithExpiryCheck(key, entries, false)?.data ?? null : null;
    }

    get (category: string, key: string = SINGLE_ENTRY_CATEGORY_KEY ) : unknown {
        const categoryCache = this.getCategoryCache(category, false);
        if (categoryCache) {
            return this.getEntryWithExpiryCheck(key, categoryCache)?.data ?? null;
        }
        return null;
    }

    put (category: string, key: string = SINGLE_ENTRY_CATEGORY_KEY, data: object)  {
        const now = Date.now();
        const deadline = dataDeadlines.get(data) ?? now + DEFAULT_TTL;
        dataDeadlines.set(data, deadline);
        const entry: CacheEntry = {
            data: data,
            lastFetched: now,
            ttl: Math.max(0, deadline - now)
        }

        const categoryCache = this.getCategoryCache(category, true);
        if (categoryCache != null) {
            const oldVal = this.getEntryWithExpiryCheck(key, categoryCache);
            if (oldVal == null && categoryCache.size >= DEFAULT_MAX_CACHE_PER_CATEGORY) {
                // We will be adding to the cache (not replacing)
                this.removeOldestEntry(categoryCache);
            }
            categoryCache.set(key, entry);
        }
    }

    getOrFetch<T extends object>(
        category: string,
        key: string = SINGLE_ENTRY_CATEGORY_KEY,
        fetcher: () => Promise<T>,
    ): Promise<T> {
        let categoryRequests = this.inFlight.get(category);
        const existing = categoryRequests?.get(key) as Promise<T> | undefined;
        if (existing) return existing;

        if (!categoryRequests) {
            categoryRequests = new Map<string, Promise<object>>();
            this.inFlight.set(category, categoryRequests);
        }

        const request = fetcher().finally(() => {
            const requests = this.inFlight.get(category);
            if (requests?.get(key) === request) requests.delete(key);
            if (requests?.size === 0) this.inFlight.delete(category);
        });
        categoryRequests.set(key, request);
        return request;
    }

    clear() {
        this.generation++;
        this.cache.clear();
        this.inFlight.clear();
    }

    private getCategoryCache(category: string, createIfMissing: boolean) {
        let categoryCache = this.cache.get(category);
        if (!categoryCache && createIfMissing) {
            categoryCache = new Map<string, CacheEntry>();
            this.cache.set(category, categoryCache);
        }
        return categoryCache;
    }

    private getEntryWithExpiryCheck (key: string, categoryCache: Map<string, CacheEntry>, prune = true) {
        const val = categoryCache.get(key);
        if (val != null) {
            const now = Date.now();
            if (now < (val.lastFetched + val.ttl)) {
                return val;
            } else if (prune) {
                // expired cache / remove
                categoryCache.delete(key);
            }
        }
        return null;
    }

    private removeOldestEntry (categoryCache: Map<string, CacheEntry>) {
        let oldestKey = null;
        let oldestEntryTime: number = Number.MAX_SAFE_INTEGER;
        for (const [key, value] of categoryCache) {
            if (oldestKey == null) {
                oldestKey = key;
                oldestEntryTime = value.lastFetched;
            } else if (value.lastFetched < oldestEntryTime) {
                oldestEntryTime = value.lastFetched;
                oldestKey = key;
            }
        }
        if (oldestKey != null) {
            categoryCache.delete(oldestKey);
        }
    }
}

export const applicationCache = new Cache();
