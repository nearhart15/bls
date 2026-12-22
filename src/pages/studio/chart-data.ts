import { type Game } from "./model";

export interface Data {
  a: Game[];
  b: Game[];
  rival: string;
}
export const colors = ["var(--lab-primary)", "var(--lab-secondary)", "var(--lab-third)"];
