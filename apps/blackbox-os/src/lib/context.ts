import { getContext, setContext } from "svelte";
import type { OsState } from "./os.svelte";

const KEY = Symbol("blackbox-os");
export const provideOs = (os: OsState) => setContext(KEY, os);
export const useOs = () => getContext<OsState>(KEY);
