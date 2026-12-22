import {createContext} from "react";
import type {DataSource} from "../data-source";

export interface BowlerSelection {
    id: string;
    source: DataSource;
    entry: string;
}
export const BowlerSelectionContext=createContext<((id:string)=>void)|undefined>(undefined);
