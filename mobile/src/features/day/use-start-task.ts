import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { startRoute } from "./start-route.ts";
import type { AssignedTask } from "./types.ts";

export function useStartTask(): (task: AssignedTask) => void {
  const { push } = useNavigation();
  return (task) => {
    push(startRoute(task));
  };
}
