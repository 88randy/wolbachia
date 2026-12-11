/** Mexican Spanish messages of the `snapshots` area (W80 frozen weekly figures). */
import type { AreaCatalog } from "../area.ts";

export const snapshots = {
  "snapshots.list.title": "Cifras congeladas",
  "snapshots.list.description":
    "Fotografía semanal e inmutable de una cifra. Congelar otra vez agrega una revisión y conserva las anteriores.",
  "snapshots.list.freeze": "Congelar cifra",
  "snapshots.filter.metric": "Cifra",
  "snapshots.filter.center": "Centro",
  "snapshots.filter.quadrant": "Cuadrante",
  "snapshots.filter.epiYear": "Año epidemiológico",
  "snapshots.filter.epiWeek": "Semana epidemiológica",
  "snapshots.column.week": "Semana",
  "snapshots.column.metric": "Cifra",
  "snapshots.column.area": "Zona",
  "snapshots.column.value": "Valor",
  "snapshots.column.revision": "Revisión",
  "snapshots.column.status": "Estado",
  "snapshots.area.organization": "Toda la organización",
  "snapshots.value.pending": "Pendiente",
  "snapshots.status.complete": "Completa",
  "snapshots.status.partial": "Parcial",
  "snapshots.reason.protocolNotVerified":
    "La fórmula de esta cifra aún no está verificada, por eso no se muestra un número.",
  "snapshots.quickView.kind": "Cifra congelada",
  "snapshots.quickView.protocol": "Protocolo",
  "snapshots.quickView.cutoff": "Corte de datos",
  "snapshots.quickView.frozenBy": "Congelada por",
  "snapshots.quickView.reason": "Motivo sin valor",
  "snapshots.quickView.numerator": "Numerador",
  "snapshots.quickView.denominator": "Denominador",
  "snapshots.quickView.excluded": "Excluidos",
  "snapshots.quickView.sources": "Ver los registros de esa semana",
  "snapshots.quickView.sourcesNote":
    "Los registros se muestran como están hoy; la cifra congelada conserva los del corte.",
  "snapshots.form.title": "Congelar cifra",
  "snapshots.form.description":
    "Calcula la cifra con los datos de hoy y la guarda. Si ya existe una para esa semana y zona, se agrega la siguiente revisión.",
  "snapshots.form.metric": "Cifra",
  "snapshots.form.metricPlaceholder": "Elige una cifra",
  "snapshots.form.epiYear": "Año epidemiológico",
  "snapshots.form.epiWeek": "Semana epidemiológica",
  "snapshots.form.center": "Centro",
  "snapshots.form.quadrant": "Cuadrante",
  "snapshots.form.allQuadrants": "Todo el centro",
  "snapshots.form.required": "Este dato es obligatorio.",
  "snapshots.form.invalidYear": "Escribe un año de cuatro cifras.",
  "snapshots.form.invalidWeek": "Escribe una semana del 1 al 53.",
  "snapshots.form.saved": "Cifra congelada: revisión {revision}.",
  "snapshots.form.busy":
    "Otra persona está cambiando la configuración de la organización. Tus datos siguen aquí: vuelve a intentarlo en unos segundos.",
  "snapshots.form.invalidWeekForYear": "Esa semana no existe en ese año.",
} as const satisfies AreaCatalog<"snapshots">;
