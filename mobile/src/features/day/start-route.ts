import type { Route } from "../../navigation/routes.ts";
import type { AssignedTask } from "./types.ts";

/**
 * What "Empezar" opens for a point of the route: a release goes to its own capture, a new trap to
 * the placing wizard, a scheduled removal to the existing removal capture of the point's current
 * ovitrap, and every other action starts by scanning the ovitrap QR.
 */
export function startRoute(task: AssignedTask): Route {
  if (task.action === "release")
    return { name: "releaseCapture", taskId: task.id, deviceId: null, manualCapture: false };
  if (task.action === "remove" && task.ovitrap_id !== undefined)
    return { name: "ovitrapRemove", ovitrapId: task.ovitrap_id, manualCapture: false };
  if (task.action === "place") return { name: "ovitrapCapture", pointId: task.point_id };
  return { name: "qrScanner" };
}
