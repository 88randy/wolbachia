import { unwrap } from "@wolbachia/api-client";
import type { AreaDef } from "../area-home/area-def";
import { total } from "../area-home/area-reads";
import { PERMIT_MANAGE } from "./permits/permissions";
import { RELEASE_READ } from "./records/releases-query";

const ONE = { page_size: 1 } as const;

/**
 * Releases home (issue 450): permits, release devices and releases. The lists have no state
 * filter (pending, suspended, expiring), so the figures are totals and there is no inbox yet.
 */
export const RELEASES_HOME: AreaDef = {
  id: "releases",
  titleKey: "shell.nav.releases",
  descriptionKey: "hub.releases.description",
  stripKey: "hub.relHome.strip",
  stages: [
    {
      id: "permits",
      permissions: [PERMIT_MANAGE],
      labelKey: "permits.list.title",
      unitKey: "hub.relHome.unitPermits",
      link: { to: "/releases/permits" },
      value: total("permits", ({ client, signal, center }) =>
        client
          .GET("/api/v1/permits/", { params: { query: { ...center, ...ONE } }, signal })
          .then(unwrap),
      ),
    },
    {
      id: "devices",
      permissions: [RELEASE_READ],
      labelKey: "releases.devices.title",
      unitKey: "hub.relHome.unitDevices",
      link: { to: "/releases/devices" },
      value: total("devices", ({ client, signal, center }) =>
        client
          .GET("/api/v1/release-devices/", { params: { query: { ...center, ...ONE } }, signal })
          .then(unwrap),
      ),
    },
    {
      id: "releases",
      permissions: [RELEASE_READ],
      labelKey: "releases.records.title",
      unitKey: "hub.relHome.unitReleases",
      link: { to: "/releases/records" },
      value: total("releases", ({ client, signal, center }) =>
        client
          .GET("/api/v1/releases/", { params: { query: { ...center, ...ONE } }, signal })
          .then(unwrap),
      ),
    },
  ],
  shortcuts: [
    {
      id: "records",
      permissions: [RELEASE_READ],
      labelKey: "releases.records.title",
      descriptionKey: "hub.releases.records",
      link: { to: "/releases/records" },
    },
    {
      id: "devices",
      permissions: [RELEASE_READ],
      labelKey: "releases.devices.title",
      descriptionKey: "hub.releases.devices",
      link: { to: "/releases/devices" },
    },
    {
      id: "permits",
      permissions: [PERMIT_MANAGE],
      labelKey: "permits.list.title",
      descriptionKey: "hub.releases.permits",
      link: { to: "/releases/permits" },
    },
    {
      id: "permit-types",
      permissions: [PERMIT_MANAGE],
      labelKey: "permits.types.title",
      descriptionKey: "hub.releases.permitTypes",
      link: { to: "/releases/permit-types" },
    },
  ],
};
