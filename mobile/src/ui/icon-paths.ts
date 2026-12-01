/**
 * Icon outlines from the Codequim design (`design/mobile/source/*.dc.html`, the `<symbol>` sprites):
 * 24 x 24 viewBox, drawn with a 2.25 stroke, no fill. Add an icon here only when a screen uses it.
 * `settings` is the one icon not in the design (it has no entry point to P31 yet); it follows the same style.
 */
export const ICON_PATHS = {
  alert: "M12 3 2 20h20L12 3zM12 10v4M12 17v.5",
  ban: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM5.6 5.6l12.8 12.8",
  check: "M5 12.5 10 17.5 19 7",
  calendar:
    "M16 14v2.2l1.6 1M16 2v3M21 7.338V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h2.338M3 9h5.859M8 2v3M22 16a6 6 0 1 0-12 0 6 6 0 0 0 12 0",
  close: "M6 6l12 12M6 18 18 6",
  pencil: "M4 16 16 4l4 4L8 20H4v-4zM13 7l4 4",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9a2.5 2.5 0 1 1 4 2l-1.5 1v2M12 17v.5",
  cloudOk: "M7 19h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 10.5 4.25 4.25 0 0 0 7 19zM9 14.5l2 2 4-4",
  cloudUp:
    "M7 19h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 10.5 4.25 4.25 0 0 0 7 19zM12 16v-5M9.5 13.5 12 11l2.5 2.5",
  filter: "M3 5h18l-7 8v6l-4 2v-8z",
  layers: "M12 3 3 8l9 5 9-5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1",
  map: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16",
  navigation: "M3 10l18-7-7 18-3-8z",
  door: "M5 21V3h14v18M2 21h20M14 12h.1",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  move: "M3 12h18M3 12l4-4M3 12l4 4M21 12l-4-4M21 12l-4 4",
  location: "M12 3v3M12 18v3M3 12h3M18 12h3M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z",
  fingerprint:
    "M12 11v4M8.5 8.5A4.5 4.5 0 0 1 16.5 11v3M7.5 12v2a4.5 4.5 0 0 0 1.5 3.4M12 3a8 8 0 0 0-8 8v1M20 13v-2a8 8 0 0 0-3-6.2M16 17.5a8 8 0 0 1-1 3",
  lock: "M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  noSignal: "M4 20v-3M9 20v-6M14 20v-4M19 20v-2M3 3l18 18M14 11V9M19 13V5",
  phone: "M7 3h10v18H7zM11 18h2",
  refresh: "M20 11a8 8 0 0 0-14.5-4.5L3 9M3 4v5h5M4 13a8 8 0 0 0 14.5 4.5L21 15M21 20v-5h-5",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  shield: "M12 3l8 3v6c0 4.5-3.5 8-8 9-4.5-1-8-4.5-8-9V6z",
  settings: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21",
} as const;

export type IconName = keyof typeof ICON_PATHS;
