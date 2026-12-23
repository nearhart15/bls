import {reportDataQuality, type DataQuality} from "../../../data/utils/data-quality";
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

import {useEffect, useState, useRef, useId, useMemo} from "react";
import {useContextCache} from "./context-cache";

export interface CachedFetcherReturn<T> {
    data: T | null;
    isLoading: boolean;
    error: unknown;
}
export function useCachedFetcher<T extends object>(fetcher :() => Promise<T>, category: string, key?:string, enabled=true): CachedFetcherReturn<T> {
    const contextCache = useContextCache();
    // Returning to the same key after a switch starts a distinct load.
    const source = useMemo(() => ({category, key, contextCache, enabled}), [category, key, contextCache, enabled]);
    // Remounting a tab with fresh data should not paint a one-frame spinner.
    const [result, setResult] = useState<{source: typeof source; value: CachedFetcherReturn<T>} | undefined>(() => {
        const data = enabled ? contextCache?.peek(category, key) as T | null | undefined : null;
        return data ? {source, value: {data, isLoading: false, error: null}} : undefined;
    });
    const noticeId = useId();
    const fetcherRef = useRef(fetcher);
    useEffect(() => { fetcherRef.current = fetcher; }, [fetcher]);

    useEffect(() => {
        if (!source.enabled) return;
        let cancelled = false;
        const {category, key, contextCache} = source;
        async function load() {
            const cached = contextCache?.get(category, key) as T | null | undefined;
            if (cached != null) return cached;
            const generation = contextCache?.version;
            const data = await (contextCache
                ? contextCache.getOrFetch(category, key, () => fetcherRef.current())
                : fetcherRef.current());
            if (cancelled) return data;
            const warnings = (data as DataQuality).warnings ?? [];
            reportDataQuality(noticeId, warnings);
            if (contextCache && contextCache.version === generation && warnings.length === 0) {
                contextCache.put(category, key, data);
            }
            return data;
        }
        void load().then(data => {
            if (!cancelled) setResult(previous => previous?.source === source && previous.value.data === data
                ? previous : {source, value: {data, isLoading: false, error: null}});
        }).catch((error: unknown) => {
            if (cancelled) return;
            console.error(error);
            setResult({source, value: {data: null, isLoading: false, error}});
        });
        return () => { cancelled = true; reportDataQuality(noticeId, []); };
    }, [source, noticeId]);

    if (!enabled) return {data:null,isLoading:false,error:null};
    return result?.source === source ? result.value : {data: null, isLoading: true, error: null};
}
