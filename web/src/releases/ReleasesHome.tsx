import { AreaHomeScreen } from "../area-home/AreaHomeScreen";
import { RELEASES_HOME } from "./releases-home";

/** Releases home (issue 450) on the area-home template. */
export function ReleasesHome() {
  return <AreaHomeScreen def={RELEASES_HOME} />;
}
