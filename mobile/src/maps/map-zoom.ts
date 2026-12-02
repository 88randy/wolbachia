/** Zoom levels at which each kind of label is readable. Below them the map shows shapes only. */
export const ZONE_LABEL_ZOOM = 13.5;
export const POINT_LABEL_ZOOM = 15;
/** "Next point" never zooms closer than this: the quadrant's neighbours stay on screen. */
export const POINT_FOCUS_MAX_ZOOM = 17;
/** Used until the map reports its real zoom: city overview, so nothing overlaps. */
export const OVERVIEW_ZOOM = 12;
