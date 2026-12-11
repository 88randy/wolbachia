---
table: "field-work"
order: 80
term: "importación de cuadrantes"
code_name: "quadrant import"
api: "`/quadrant-imports/`, `QuadrantImport`, `QuadrantImportApplication`"
---
Insert-only staged GeoJSON upload for one center with a result per feature (`valid`/`invalid` + error code); applying creates every quadrant and its first version, or none (#462 S2).
