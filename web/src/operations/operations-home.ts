import { unwrap } from "@wolbachia/api-client";
import type { AreaDef } from "../area-home/area-def";
import { INBOX_ROWS } from "../area-home/area-def";
import { total } from "../area-home/area-reads";

const ONE = { page_size: 1 } as const;
const OLDEST = { ordering: "created_at", page_size: INBOX_ROWS } as const;

/** Operations home (issue 450): field shifts, ingest reviews and relocation requests. */
export const OPERATIONS_HOME: AreaDef = {
  id: "operations",
  titleKey: "reviews.workspace.operations",
  descriptionKey: "hub.operations.description",
  stripKey: "hub.opsHome.strip",
  stages: [
    {
      id: "live",
      permissions: ["shift.read"],
      labelKey: "hub.opsHome.live",
      unitKey: "hub.opsHome.unitShifts",
      link: { to: "/operations/shifts", search: { status: "open" } },
      value: total("shifts-open", ({ client, signal, center }) =>
        client
          .GET("/api/v1/shifts/", {
            params: { query: { ...center, status: "open", ...ONE } },
            signal,
          })
          .then(unwrap),
      ),
    },
    {
      id: "reviews",
      permissions: ["review_item.read"],
      labelKey: "hub.opsHome.reviews",
      unitKey: "hub.opsHome.unitEvents",
      link: { to: "/operations/reviews", search: { kind: "in_review" } },
      value: total("reviews-in-review", ({ client, signal }) =>
        client
          .GET("/api/v1/review-items/", {
            params: { query: { kind: "in_review", ...ONE } },
            signal,
          })
          .then(unwrap),
      ),
      badge: {
        tone: "critical",
        labelKey: "hub.opsHome.rejected",
        link: { to: "/operations/reviews", search: { kind: "rejected" } },
        value: total("reviews-rejected", ({ client, signal }) =>
          client
            .GET("/api/v1/review-items/", {
              params: { query: { kind: "rejected", ...ONE } },
              signal,
            })
            .then(unwrap),
        ),
      },
    },
    {
      id: "relocations",
      permissions: ["relocation.read"],
      labelKey: "hub.opsHome.relocations",
      unitKey: "hub.opsHome.unitRequests",
      link: { to: "/operations/relocations", search: { status: "pending" } },
      value: total("relocations-pending", ({ client, signal }) =>
        client
          .GET("/api/v1/relocations/", { params: { query: { status: "pending", ...ONE } }, signal })
          .then(unwrap),
      ),
    },
  ],
  inbox: {
    titleKey: "hub.opsHome.inbox",
    sources: [
      {
        kind: "review",
        key: "reviews",
        viewAll: { to: "/operations/reviews", search: { kind: "in_review" } },
        permissions: ["review_item.read"],
        actionKey: "hub.opsHome.kindReview",
        titleKey: "hub.opsHome.reviewTitle",
        tone: "warning",
        read: async ({ client, signal }) =>
          unwrap(
            await client.GET("/api/v1/review-items/", {
              params: { query: { kind: "in_review", ...OLDEST } },
              signal,
            }),
          ).results.map((row) => ({
            id: row.id,
            code: row.code,
            at: row.created_at,
            link: { to: "/operations/reviews", search: { kind: "in_review", search: row.code } },
          })),
      },
      {
        kind: "relocation",
        key: "relocations",
        viewAll: { to: "/operations/relocations", search: { status: "pending" } },
        permissions: ["relocation.read"],
        actionKey: "hub.opsHome.kindRelocation",
        titleKey: "hub.opsHome.relocationTitle",
        tone: "info",
        read: async ({ client, signal }) =>
          unwrap(
            await client.GET("/api/v1/relocations/", {
              params: { query: { status: "pending", ...OLDEST } },
              signal,
            }),
          ).results.map((row) => ({
            id: row.id,
            code: row.code,
            at: row.created_at,
            link: { to: "/operations/relocations", search: { status: "pending", code: row.code } },
          })),
      },
    ],
  },
  shortcuts: [
    {
      id: "live",
      permissions: ["shift.read"],
      labelKey: "live.title",
      descriptionKey: "hub.operations.live",
      link: { to: "/operations/live" },
    },
    {
      id: "shifts",
      permissions: ["shift.read"],
      labelKey: "shift.page.title",
      descriptionKey: "hub.operations.shifts",
      link: { to: "/operations/shifts", search: { status: "closed" } },
    },
    {
      id: "reviews",
      permissions: ["review_item.read"],
      labelKey: "reviews.workspace.title",
      descriptionKey: "hub.operations.reviews",
      link: { to: "/operations/reviews" },
    },
    {
      id: "relocations",
      permissions: ["relocation.read"],
      labelKey: "relocations.workspace.title",
      descriptionKey: "hub.operations.relocations",
      link: { to: "/operations/relocations" },
    },
  ],
};
