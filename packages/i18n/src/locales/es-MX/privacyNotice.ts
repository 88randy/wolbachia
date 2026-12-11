/** Mexican Spanish messages of the privacy notice gate and its W68 administration (#120). */
import type { AreaCatalog } from "../area.ts";

export const privacyNotice = {
  "privacyNotice.gate.title": "Aviso de privacidad",
  "privacyNotice.gate.intro":
    "Para seguir usando la plataforma, lee la versión {version} del aviso y confirma que la leíste.",
  "privacyNotice.gate.bodyLabel": "Texto del aviso",
  "privacyNotice.gate.accept": "Confirmo que leí el aviso",
  "privacyNotice.gate.signOut": "Cerrar sesión",
  "privacyNotice.gate.optionalTitle": "Usos opcionales",
  "privacyNotice.gate.optionalHint": "No son obligatorios. Puedes continuar sin aceptarlos.",
  "privacyNotice.gate.loading": "Cargando el aviso de privacidad.",
  "privacyNotice.gate.failed": "No se pudo guardar tu confirmación. Inténtalo de nuevo.",
  "privacyNotice.gate.loadFailed": "No se pudo cargar el aviso. Inténtalo de nuevo.",
  "privacyNotice.gate.retry": "Reintentar",
  "privacyNotice.admin.title": "Aviso de privacidad",
  "privacyNotice.admin.description":
    "Cada versión publicada se conserva y no se edita. Al publicar una nueva, todas las personas deben confirmarla otra vez.",
  "privacyNotice.admin.publish": "Publicar versión",
  "privacyNotice.admin.publishDescription":
    "Escribe el texto en español; el inglés es opcional y, si falta, se muestra el español.",
  "privacyNotice.admin.version": "Versión",
  "privacyNotice.admin.versionHint": "Un identificador corto y único, por ejemplo 2026-02.",
  "privacyNotice.admin.bodyEs": "Texto en español (México)",
  "privacyNotice.admin.bodyEn": "Texto en inglés (opcional)",
  "privacyNotice.admin.purposes": "Usos opcionales",
  "privacyNotice.admin.purposesHint": "Códigos separados por coma. Déjalo vacío si no hay.",
  "privacyNotice.admin.submit": "Publicar",
  "privacyNotice.admin.published": "Versión publicada.",
  "privacyNotice.admin.history": "Versiones publicadas",
  "privacyNotice.admin.historyEmpty": "Todavía no se publica ninguna versión.",
  "privacyNotice.admin.colVersion": "Versión",
  "privacyNotice.admin.colEffective": "Vigente desde",
  "privacyNotice.admin.colAuthor": "Publicada por",
  "privacyNotice.admin.colLanguages": "Idiomas",
  "privacyNotice.admin.colPurposes": "Usos opcionales",
  "privacyNotice.admin.noPurposes": "Ninguno",
  "privacyNotice.admin.unknownAuthor": "Sistema",
  "privacyNotice.admin.errorExists": "Ya existe una versión con ese identificador.",
  "privacyNotice.admin.errorBeforeCurrent":
    "La fecha de vigencia no puede ser anterior a la de la versión actual.",
  "privacyNotice.admin.errorGeneric": "No se pudo publicar. Revisa los datos e inténtalo de nuevo.",
  "privacyNotice.admin.loadFailed": "No se pudo cargar el historial. Inténtalo de nuevo.",
} as const satisfies AreaCatalog<"privacyNotice">;
