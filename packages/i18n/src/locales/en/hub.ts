/** English messages of the `hub` area: exactly the keys of `../es-MX/hub.ts`. */
import type { hub as source } from "../es-MX/hub.ts";

export const hub: Record<keyof typeof source, string> = {
  "hub.home.greeting": "Hi, {name}",
  "hub.home.subtitle": "This is what needs your attention today.",
  "hub.home.shortcuts": "Shortcuts",
  "hub.card.open": "Open",

  "hub.invHome.scan": "Scan or type a code",
  "hub.invHome.scanHint": "Lot, piece or transfer: takes you to its record.",
  "hub.invHome.settings": "Inventory settings",
  "hub.invHome.warehouse": "In the warehouse",
  "hub.invHome.warehouseSub": "Drafts: {count}",
  "hub.invHome.conditionHolds": "Held by conditions: {count}",
  "hub.invHome.transit": "In transit",
  "hub.invHome.transitSub": "To dispatch: {count}",
  "hub.invHome.openDiscrepancies": "Open discrepancies: {count}",
  "hub.invHome.couriers": "With couriers",
  "hub.invHome.couriersSub": "Planned: {count}",
  "hub.invHome.returnsUnavailable": "Returns to accept cannot be read from here yet.",
  "hub.invHome.used": "Write-offs, last 7 days",
  "hub.invHome.inbox": "Pending",
  "hub.invHome.kindReceive": "Receive",
  "hub.invHome.kindDispatch": "Dispatch",
  "hub.invHome.kindResolve": "Resolve",
  "hub.invHome.toReceive": "Transfer to receive",
  "hub.invHome.toDispatch": "Transfer to dispatch",
  "hub.invHome.discrepancy": "Open discrepancy",

  "hub.inventory.description":
    "Follow the path of the material: it arrives, is stored, moves and is handed out.",
  "hub.inventory.setup.locations.title": "Warehouses",
  "hub.inventory.setup.supplies.title": "Supply catalog",

  "hub.operations.description": "Shifts, reviews and relocations of field work.",
  "hub.operations.reviews": "Records that need a decision.",
  "hub.operations.relocations": "Requests to move ovitraps.",
  "hub.operations.live": "Who is out in the field right now, and where.",
  "hub.operations.shifts": "Closed shifts and their daily summary.",

  "hub.lab.description": "Bag reception, egg counts and lab write-offs.",
  "hub.lab.bags": "Receive the bags that arrive from the field.",
  "hub.lab.eggCounts": "Count the eggs on each egg paddle.",
  "hub.lab.writeOffs": "Dispose of lab bags and material.",
  "hub.lab.history": "Review and correct previous counts.",

  "hub.people.description": "Staff trainings and evaluations.",
  "hub.people.trainings": "Courses, attendees and validity.",
  "hub.people.evaluations": "Field observations with their rubric.",

  "hub.fleet.description": "Motorcycles, inspections and services.",
  "hub.fleet.motorcycles": "Status of each motorcycle, inspections and services.",

  "hub.releases.description": "Release permits and their types.",
  "hub.releases.records": "Recorded releases with their permit, lot and map point.",
  "hub.releases.devices": "Release devices, their source lot and status.",
  "hub.community.description": "Community activities: notices, talks and meetings.",
  "hub.releases.permits": "Active, expiring and suspended permits.",
  "hub.releases.permitTypes": "Permit types and their requirements.",

  "hub.quadrants.description": "Quadrant map, points and closures.",
  "hub.notifications.description": "Notices and alerts for you.",
  "hub.incidents.description": "Open incidents and their follow-up.",
  "hub.portal.summary": "Overall program indicators.",
  "hub.portal.trends": "Releases by week.",
  "hub.portal.map": "Coverage by quadrant.",
  "hub.settings.description": "Organization, roles, phones and rules.",
  "hub.settings.incidentTypes": "Incident types, severity and owners.",
};
