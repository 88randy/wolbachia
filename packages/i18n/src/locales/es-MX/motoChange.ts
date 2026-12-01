import type { AreaCatalog } from "../area.ts";

/** Courier app: change the motorcycle during a shift (#389). */
export const motoChange = {
  "motoChange.screen.title": "Cambiar moto",
  "motoChange.reason.question": "¿Por qué cambias de moto?",
  "motoChange.reason.hint": "Elige el motivo. Si es otro, cuéntanos qué pasó.",
  "motoChange.motorcycle.question": "¿A qué moto cambias?",
  "motoChange.motorcycle.hint": "Ahora estás con {code}. Elige la moto nueva.",
  "motoChange.odometer.question": "Kilómetros de las dos motos",
  "motoChange.odometer.hint": "Anota lo que marca cada odómetro en este momento.",
  "motoChange.checklist.question": "Revisa la moto nueva",
  "motoChange.checklist.hint": "La misma revisión de seguridad que al empezar el día.",
  "motoChange.incident.question": "¿Reportas la avería?",
  "motoChange.incident.hint":
    "El reporte sale junto con el cambio. Si no hay señal, se guarda y sale después.",
  "motoChange.field.note": "Cuéntanos qué pasó (obligatorio)",
  "motoChange.field.current": "La moto que traes ahora",
  "motoChange.field.noteOptional": "Nota (opcional)",
  "motoChange.field.fromKm": "Kilómetros finales de {code}",
  "motoChange.field.toKm": "Kilómetros iniciales de {code}",
  "motoChange.field.noMotorcycles": "No hay lista de motos en este teléfono.",
  "motoChange.field.noReasons": "No hay lista de motivos en este teléfono.",
  "motoChange.field.downloadHint": "Conéctate a internet para bajarla y vuelve a intentar.",
  "motoChange.warn.toBelowLast":
    "Es menor al último dato de esta moto. Puedes seguir; tu supervisor lo revisará.",
  "motoChange.warn.severe":
    "Hay una falla grave en la moto nueva. Se guarda el cambio y avisamos a tu supervisor.",
  "motoChange.action.save": "Guardar cambio",
  "motoChange.action.discard": "Descartar este cambio",
  "motoChange.action.reportIncident": "Sí, reportar la avería",
  "motoChange.action.skipIncident": "Ahora no",
  "motoChange.incident.incomplete":
    "Completa el tipo y la descripción del reporte, o elige Ahora no.",
  "motoChange.incident.older":
    "Tienes un reporte sin enviar de antes. Envíalo en Reportar problema o elige Ahora no.",
  "motoChange.issue.unconfigured":
    "Falta la lista de motivos o de revisión. Conéctate y vuelve a intentar.",
  "motoChange.issue.reason": "Elige el motivo del cambio.",
  "motoChange.issue.note": "Cuéntanos qué pasó para continuar.",
  "motoChange.issue.noteLong": "La nota es muy larga (máximo 500 caracteres).",
  "motoChange.issue.motorcycle": "Elige la moto nueva.",
  "motoChange.issue.sameMotorcycle": "Elige una moto distinta a la que traes.",
  "motoChange.issue.motorcycleBlocked": "Esa moto está bloqueada. Elige otra.",
  "motoChange.issue.fromOdometer": "Anota los kilómetros finales de la moto anterior.",
  "motoChange.issue.fromOdometerLow":
    "Los kilómetros finales no pueden ser menores a los que tenía al empezar a usarla.",
  "motoChange.issue.toOdometer": "Anota los kilómetros iniciales de la moto nueva.",
  "motoChange.issue.checklist": "Contesta todos los puntos de la revisión.",
  "motoChange.issue.checklistNote": "Falta una nota en un punto que la pide.",
  "motoChange.issue.catalogChanged":
    "La lista de revisión cambió y había una falla en un punto que ya no está. Avisa a tu supervisor.",
  "motoChange.error.shift": "Para cambiar de moto necesitas un día abierto y sin bloqueo.",
  "motoChange.error.stale": "La moto cambió mientras llenabas esto. Empieza de nuevo.",
  "motoChange.error.catalog": "Falta bajar la lista de motos. Conéctate y vuelve a intentar.",
  "motoChange.close.hint": "Cierras con {code}.",
  "motoChange.saved.title": "Cambio guardado",
  "motoChange.saved.change": "Cambio de moto",
  "motoChange.saved.incident": "Reporte de avería",
  "motoChange.status.phone": "Guardado en el teléfono. Sale cuando haya señal.",
  "motoChange.status.received": "El servidor ya lo recibió.",
  "motoChange.status.inReview": "Tu supervisor lo revisará.",
  "motoChange.status.rejected": "No se aceptó. Sigues con {code}.",
  "motoChange.status.rejectedIncident":
    "No se aceptó el reporte. El cambio de moto no depende de él.",
  "motoChange.saved.again": "Hacer otro cambio",
} as const satisfies AreaCatalog<"motoChange">;
