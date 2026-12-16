import { useLayoutEffect, useState } from "react";
import {useSearchParams, useLocation } from "react-router";
import { readStorage, writeStorage } from "../safe-storage";

// Keep this browser history entry's view while its profile is mounted.
const views = new Map<string, unknown>();
export function useDirectoryField<T>(field: string, initial: T) {
  const key = useLocation().key + ":" + field;
  const [value, setValue] = useState<T>(() =>
    views.has(key) ? (views.get(key) as T) : initial,
  );
  useLayoutEffect(() => {
    views.set(key, value);
    if (views.size > 200) views.delete(views.keys().next().value ?? "");
  }, [key, value]);
  return [value, setValue] as const;
}
export function useDirectory(ready: boolean) {
  const {key}=useLocation();
  const [params,update]=useSearchParams();
  const query=params.get("q")??"";
  function setQuery(value:string){
    const next=new URLSearchParams(params);
    if(value)next.set("q",value);else next.delete("q");
    update(next,{replace:true,preventScrollReset:true});
  }
  useLayoutEffect(() => {
    if (!ready) return;
    const y = views.get(key + ":scroll");
    const frame = window.requestAnimationFrame?.(() => {
      if (typeof y === "number")
        window.scrollTo({ top: y, behavior: "instant" });
    });
    return () => {
      window.cancelAnimationFrame?.(frame);
      views.set(key + ":scroll", window.scrollY);
    };
  }, [ready, key]);
  return [query,setQuery] as const;
}
export const thresholds = [1, 3, 6, 9, 12, 21, 36];
export function useEligibility() {
  const [minimum, change] = useState(() => {
    const saved = Number(readStorage("bls-eligibility"));
    return thresholds.includes(saved) ? saved : 9;
  });
  return [
    minimum,
    (n: number) => {
      change(n);
      writeStorage("bls-eligibility", String(n));
    },
  ] as const;
}
