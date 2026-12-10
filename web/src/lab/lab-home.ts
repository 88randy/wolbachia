import { unwrap } from "@wolbachia/api-client";
import type { AreaDef, ReadContext, ShortcutDef } from "../area-home/area-def";
import { INBOX_ROWS } from "../area-home/area-def";
import { total } from "../area-home/area-reads";
import { shortcut } from "../area-home/shortcut";

const ONE = { page: 1, page_size: 1 } as const;

function bags(labStatus: "expected" | "pending_count", { client, signal }: ReadContext) {
  return client
    .GET("/api/v1/bags/", {
      params: { query: { lab_status: labStatus, status: "active", ...ONE } },
      signal,
    })
    .then(unwrap);
}

function pcrSummary({ client, signal }: ReadContext) {
  return client.GET("/api/v1/pcr-batches/summary/", { signal }).then(unwrap);
}

/** Every lab screen, by the permission that opens it (the former hub cards). */
const LAB_SHORTCUTS: readonly ShortcutDef[] = [
  shortcut("bags", ["bag.receive"], ["/lab/bags", "labReception.page.title", "hub.lab.bags"]),
  shortcut(
    "egg-counts",
    ["egg_count.create"],
    ["/lab/egg-counts", "lab.count.title", "hub.lab.eggCounts"],
  ),
  shortcut(
    "recounts",
    ["recount.create", "recount.adjudicate"],
    ["/lab/recounts", "lab.recounts.title", "lab.hub.recounts"],
  ),
  shortcut("results", ["sample.read"], ["/lab/results", "lab.results.title", "lab.hub.results"]),
  shortcut("pcr", ["pcr.read"], ["/lab/pcr", "pcr.list.title", "pcr.home.card"]),
  shortcut(
    "shipments",
    ["shipment.read"],
    ["/lab/shipments", "lab.shipments.title", "lab.hub.shipments"],
  ),
  shortcut(
    "paddles",
    ["egg_paddle.reuse"],
    ["/lab/paddles", "lab.paddles.title", "lab.hub.paddles"],
  ),
  shortcut(
    "materials",
    ["material_request.read"],
    ["/lab/material-requests", "lab.materials.title", "lab.hub.materials"],
  ),
  shortcut(
    "write-offs",
    ["bag.dispose"],
    ["/lab/write-offs", "allocation.lab.title", "hub.lab.writeOffs"],
  ),
  shortcut(
    "history",
    ["egg_count.read"],
    ["/lab/count-history", "lab.history.title", "hub.lab.history"],
  ),
  shortcut(
    "larval",
    ["larval_survey.read"],
    ["/lab/larval-surveys", "larval.list.title", "larval.list.description"],
  ),
  shortcut(
    "annotation-exports",
    ["egg_annotation.export"],
    ["/lab/annotation-exports", "annotationExport.page.title", "annotationExport.page.card"],
  ),
  shortcut(
    "public-counting",
    ["public_counting.review"],
    ["/lab/public-counting", "publicCounting.page.title", "publicCounting.page.card"],
  ),
];

/** Lab home (issue 450): bags arrive, get counted, samples wait for a result, PCR batches run. */
export const LAB_HOME: AreaDef = {
  id: "lab",
  titleKey: "shell.nav.lab",
  descriptionKey: "hub.lab.description",
  stripKey: "hub.labHome.strip",
  stages: [
    {
      id: "receive",
      permissions: ["bag.receive"],
      labelKey: "hub.labHome.receive",
      unitKey: "hub.labHome.unitBags",
      link: { to: "/lab/bags" },
      value: total("bags-expected", (context) => bags("expected", context)),
    },
    {
      id: "count",
      permissions: ["egg_count.create"],
      labelKey: "hub.labHome.count",
      unitKey: "hub.labHome.unitBags",
      link: { to: "/lab/egg-counts" },
      value: total("bags-pending-count", (context) => bags("pending_count", context)),
    },
    {
      id: "results",
      permissions: ["sample.read"],
      labelKey: "hub.labHome.results",
      unitKey: "hub.labHome.unitSamples",
      link: { to: "/lab/results", search: { pending_result: "true" } },
      value: total("samples-pending", ({ client, signal, center }) =>
        client
          .GET("/api/v1/wolbachia-samples/", {
            params: { query: { ...center, pending_result: true, ...ONE } },
            signal,
          })
          .then(unwrap),
      ),
    },
    {
      id: "pcr",
      permissions: ["pcr.read"],
      labelKey: "hub.labHome.pcr",
      unitKey: "hub.labHome.unitBatches",
      link: { to: "/lab/pcr" },
      value: {
        key: "pcr-in-process",
        read: async (context) => (await pcrSummary(context)).in_process,
      },
      sub: {
        labelKey: "hub.labHome.pcrPending",
        value: {
          key: "pcr-pending-results",
          read: async (context) => (await pcrSummary(context)).pending_results,
        },
      },
    },
  ],
  inbox: {
    titleKey: "hub.labHome.inbox",
    sources: [
      {
        kind: "receive",
        key: "receive",
        viewAll: { to: "/lab/bags" },
        permissions: ["bag.receive"],
        actionKey: "hub.labHome.kindReceive",
        titleKey: "hub.labHome.receiveTitle",
        tone: "info",
        read: async ({ client, signal }) =>
          unwrap(
            await client.GET("/api/v1/bags/", {
              params: {
                query: {
                  lab_status: "expected",
                  status: "active",
                  ordering: "created_at",
                  page_size: INBOX_ROWS,
                },
              },
              signal,
            }),
          ).results.map((row) => ({
            id: row.id,
            code: row.code,
            at: row.created_at,
            link: { to: "/lab/bags", search: { code: row.code } },
          })),
      },
      {
        kind: "count",
        key: "count",
        viewAll: { to: "/lab/egg-counts" },
        permissions: ["egg_count.create"],
        actionKey: "hub.labHome.kindCount",
        titleKey: "hub.labHome.countTitle",
        tone: "warning",
        read: async ({ client, signal, center }) =>
          unwrap(
            await client.GET("/api/v1/egg-counts/queue/", {
              params: { query: { ...center, ordering: "created_at", page_size: INBOX_ROWS } },
              signal,
            }),
          ).results.map((row) => ({
            id: row.id,
            code: row.code,
            link: { to: "/lab/egg-counts", search: { code: row.code } },
          })),
      },
    ],
  },
  shortcuts: LAB_SHORTCUTS,
};
