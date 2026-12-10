import { unwrap } from "@wolbachia/api-client";
import type { ShortcutDef, ValueRead } from "../area-home/area-def";
import { total } from "../area-home/area-reads";
import { shortcut } from "../area-home/shortcut";

/** Every administration screen, by the permission that opens it (the former hub cards). */
export const SETTINGS_SECTIONS: readonly ShortcutDef[] = [
  shortcut(
    "organization",
    ["organization.read"],
    ["/settings/organization", "orgAdmin.organization.title", "refresh.settings.organization"],
  ),
  shortcut(
    "centers",
    ["center.update"],
    ["/settings/organization/centers", "centersAdmin.page.title", "centersAdmin.page.hub"],
  ),
  shortcut(
    "holidays",
    ["organization.read"],
    ["/settings/holidays", "holidays.organization.title", "holidays.organization.hub"],
  ),
  shortcut(
    "users",
    ["user.read"],
    ["/settings/users", "users.page.title", "users.hub.description"],
  ),
  shortcut(
    "roles",
    ["role.read"],
    ["/settings/roles", "orgAdmin.roles.title", "refresh.settings.roles"],
  ),
  shortcut(
    "phones",
    ["device.read"],
    ["/settings/phones", "phones.page.title", "refresh.settings.phones"],
  ),
  shortcut(
    "rules",
    ["rule_parameter_version.read"],
    ["/settings/rule-parameters", "rules.page.title", "refresh.settings.rules"],
  ),
  shortcut(
    "entomology-bands",
    ["entomology_band_version.read"],
    ["/settings/entomology-bands", "rules.bands.title", "rules.bands.description"],
  ),
  shortcut(
    "catalogs",
    ["catalog.read"],
    ["/settings/catalogs", "catalogs.page.title", "refresh.settings.catalogs"],
  ),
  shortcut(
    "incident-types",
    ["incident.manage_type"],
    ["/settings/incident-types", "incidentTypes.page.title", "hub.settings.incidentTypes"],
  ),
  shortcut("api-keys", ["api_key.read"], ["/settings/api-keys", "apiKeys.title", "apiKeys.hub"]),
  shortcut(
    "notifications",
    ["notification.read"],
    ["/notifications", "users.hub.notifications", "users.hub.notificationsDescription"],
  ),
];

/** The sections with a status an existing list gives: how many are active right now. */
export const SETTINGS_STATUS: Readonly<Record<string, ValueRead>> = {
  users: total("users-active", ({ client, signal, center }) =>
    client
      .GET("/api/v1/users/", {
        params: { query: { ...center, is_active: true, page_size: 1 } },
        signal,
      })
      .then(unwrap),
  ),
  phones: total("phones-active", ({ client, signal }) =>
    client
      .GET("/api/v1/devices/", { params: { query: { is_revoked: false, page_size: 1 } }, signal })
      .then(unwrap),
  ),
};
