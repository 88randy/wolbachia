/** Mexican Spanish messages of the `kit` area (shared templates, global bar, kit gallery). */
import type { AreaCatalog } from "../area.ts";

export const kit = {
  "kit.quickView.open": "Vista rápida",
  "kit.quickView.openRecord": "Abrir registro",
  "kit.quickView.notOnPage":
    "Este registro no está en la página actual de la lista. Ábrelo para ver todos sus datos.",
  "kit.numberCell.label": "{count}: abrir la lista filtrada por {filter}",
  "kit.newMenu.label": "Nuevo",
  "kit.newMenu.empty": "Tu perfil no puede crear registros desde aquí.",
  "kit.inbox.all": "Todo",
  "kit.inbox.viewAll": "Ver todo",
  "kit.inbox.empty": "Todo al día",
  "kit.inbox.filter": "Filtrar pendientes",
  "kit.strip.label": "Dónde está el material",
  "kit.gallery.title": "Kit de interfaz",
  "kit.gallery.purpose":
    "Componentes, plantillas y estados del kit, en tema claro y oscuro. Solo en desarrollo.",
  "kit.gallery.buttons": "Botones",
  "kit.gallery.status": "Estados",
  "kit.gallery.forms": "Formulario",
  "kit.gallery.feedback": "Retroalimentación",
  "kit.gallery.layout": "Plantilla de registro",
  "kit.gallery.home": "Plantilla de inicio de área",
  "kit.gallery.sampleField": "Campo de ejemplo",
  "kit.gallery.sampleHint": "Texto de ayuda bajo el campo.",
  "kit.gallery.sampleError": "Escribe un valor.",
  "kit.gallery.toast": "Mostrar aviso",
  "kit.gallery.toastDone": "Cambios guardados",
  "kit.gallery.undo": "Deshacer",
  "kit.gallery.tooltip": "Explica por qué está deshabilitado y quién lo desbloquea.",
  "kit.gallery.disabled": "Acción bloqueada",
  "kit.gallery.light": "Claro",
  "kit.gallery.dark": "Oscuro",
} as const satisfies AreaCatalog<"kit">;
