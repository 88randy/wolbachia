import { useQuery } from "@tanstack/react-query";
import { useLabScope } from "../use-lab-scope";
import { larvalModuleOptions } from "./larval-query";

/** True only once the server said the module is off; while it loads, nothing is blocked. */
export function useLarvalModuleOff(): boolean {
  return useQuery(larvalModuleOptions(useLabScope())).data?.enabled === false;
}
