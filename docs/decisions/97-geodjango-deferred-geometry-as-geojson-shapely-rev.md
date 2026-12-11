---
id: 97
status: "Accepted (#108, owner decision)"
owner: "Owner"
---
GeoDjango deferred; geometry as GeoJSON + shapely; revisit when spatial SQL queries are needed (thousands of points): then GDAL in the Dockerfile and backend tests in Docker. Polygon-only WGS84 JSONField and Shapely 2.2.0 (bundled GEOS); no django.contrib.gis or PostGIS requirement. Haversine mean-sphere distances have at most 0.6% ellipsoid error.
