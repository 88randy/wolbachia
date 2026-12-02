import { AreaHomeScreen } from "../area-home/AreaHomeScreen";
import { FLEET_HOME } from "./fleet-home";

/** Fleet home (issue 450) on the area-home template. The area guard requires motorcycle.read. */
export function FleetHome() {
  return <AreaHomeScreen def={FLEET_HOME} />;
}
