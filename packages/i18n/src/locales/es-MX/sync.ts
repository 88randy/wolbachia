/** Mexican Spanish messages of the `sync` area. Source of the `sync.*` key list. */
import type { AreaCatalog } from "../area.ts";

export const sync = {
  "sync.result.lateWorkAfterQuadrantClose":
    "La captura es anterior al cierre del cuadrante. Un supervisor debe validar su autorización histórica antes de aplicarla.",
  "sync.result.captureBeforeDue":
    "Capturaste antes de la fecha programada de la tarea. La oficina revisará el registro y la tarea no se marca como hecha antes de tiempo.",
  "sync.result.capturedAfterQuadrantClose":
    "La captura se hizo después del cierre del cuadrante. No autoriza trabajo nuevo ahí. Contacta a tu supervisor.",
  // Result of sending a record to the server (phone inbox)
  "sync.inbox.acceptedHint": "El servidor ya recibió este registro. No tienes que hacer nada más.",
  "sync.inbox.rejectedTitle": "No aceptado",
  "sync.inbox.rejectedHint":
    "El servidor no pudo aceptar este registro. Pídele a tu supervisor que lo revise.",
  "sync.inbox.inReviewTitle": "En revisión",
  "sync.inbox.inReviewHint":
    "Un supervisor revisará este registro. Mientras tanto no tienes que hacer nada.",

  // Per-event and per-batch codes of the sync answer (the API returns codes, never text)
  "sync.result.unsupportedEventType":
    "Este registro es de un tipo que el servidor no reconoce. Actualiza la app y vuelve a intentarlo; si sigue igual, avisa a tu supervisor.",
  "sync.result.unsupportedSchemaVersion":
    "Este registro usa un formato que el servidor no reconoce. Actualiza la app para poder enviarlo.",
  "sync.result.invalidPayload":
    "Algunos datos de este registro no son válidos. Revísalo; si no puedes corregirlo, avisa a tu supervisor.",
  "sync.result.eventPayloadTooLarge":
    "Este registro es demasiado grande para enviarse. Avisa a tu supervisor.",
  "sync.result.eventIdConflict":
    "Este registro choca con otro que ya existe en el servidor. Avisa a tu supervisor y no lo captures de nuevo.",
  "sync.result.voidTargetNotFound":
    "El registro que querías anular no existe en el servidor. Avisa a tu supervisor.",
  "sync.result.voidTargetNotOwned":
    "Solo quien capturó un registro puede anularlo. Pídele a tu supervisor que lo corrija.",
  "sync.result.voidReasonCodeUnknown":
    "Este motivo ya no está disponible. Actualiza los catálogos y elige otro motivo.",
  "sync.result.voidReasonCodeDeactivated":
    "Este motivo cambió desde la última actualización. Un supervisor revisará la anulación; el registro original sigue intacto.",
  "sync.result.alreadyVoided": "Este registro ya estaba anulado. No tienes que hacer nada más.",
  "sync.result.clockSkew":
    "La hora de tu teléfono parece estar mal, así que un supervisor revisará este registro. Revisa la fecha y la hora del teléfono.",
  "sync.result.finalUploadAfterRevoke":
    "Tu sesión ya había terminado cuando se envió este registro, así que un supervisor lo revisará. Inicia sesión de nuevo si necesitas seguir trabajando.",
  "sync.result.shiftAlreadyOpen":
    "Ya tienes una jornada abierta, así que no se inició otra. Continúa con la jornada abierta o ciérrala primero.",
  "sync.result.centerInactive":
    "El centro de esta moto ya está cerrado, así que no se inició la jornada. Avisa a tu supervisor.",
  "sync.result.motorcycleInUse":
    "Esta moto ya está en una jornada abierta. Elige otra o avisa a tu supervisor.",
  "sync.result.capturedAfterShiftClose":
    "Este registro se capturó después de cerrar la jornada. Se guardó y un supervisor lo revisará. No tienes que hacer nada.",
  "sync.result.motorcycleUnknown":
    "El servidor no conoce esta moto. Revisa el código e inténtalo de nuevo; si sigue igual, avisa a tu supervisor.",
  "sync.result.motorcycleBlocked":
    "Esta moto no se puede usar por ahora. Elige otra o avisa a tu supervisor.",
  "sync.result.motorcycleBlockedPendingSevereReview":
    "Esta moto está bloqueada porque tiene una revisión grave pendiente. Elige otra moto para abrir tu jornada.",
  "sync.result.odometerOutOfRange":
    "El kilometraje no es posible. Revisa el número del tablero y captúralo de nuevo.",
  "sync.result.shiftNotOpen":
    "Esta jornada no está abierta en el servidor. Avisa a tu supervisor si aún necesitas trabajar.",
  "sync.result.shiftEventNotVoidable":
    "Una jornada no se puede anular desde el teléfono. Pide a tu supervisor que la corrija.",
  "sync.result.privacyNoticeOutdated":
    "Hay un aviso de privacidad más reciente. Léelo y acéptalo de nuevo.",
  "sync.result.privacyNoticeNotConfigured": "Por ahora no hay un aviso de privacidad que aceptar.",
  "sync.result.privacyNoticePurposeUnknown":
    "Uno de los propósitos opcionales ya no está en el aviso. Vuelve a leerlo.",
  "sync.result.privacyNoticeEventNotVoidable":
    "La aceptación de un aviso de privacidad no se puede deshacer.",
  "sync.result.shiftNotObserved": "Este turno no tiene una observación abierta que responder.",
  "sync.result.observationSuperseded":
    "El supervisor tomó una decisión más reciente sobre este turno. Revisa la observación actual.",
  "sync.result.trackSegmentNotVoidable":
    "El recorrido registrado no se puede anular desde el teléfono.",
  "sync.result.odometerDecreased":
    "El kilometraje es menor que el anterior, así que un supervisor lo revisará. No tienes que hacer nada mientras tanto.",
  "sync.result.severeCheck":
    "Reportaste una falla grave, así que la moto queda bloqueada y un supervisor lo revisará.",
  "sync.batch.deviceMismatch": "La sesión no corresponde a este teléfono. Inicia sesión de nuevo.",
  "sync.batch.payloadTooLarge":
    "El envío era demasiado grande, así que la app lo enviará en partes. No tienes que hacer nada.",
  "sync.batch.invalidCursor":
    "No pudimos actualizar tu bandeja, así que la app la pedirá completa otra vez. No tienes que hacer nada.",
  "sync.batch.syncInProgress":
    "Ya se está enviando información de tu cuenta desde otro teléfono. La app lo intentará de nuevo en unos segundos.",
  "sync.result.fuelCurrencyMismatch":
    "La organización cambió su moneda. Vuelve a capturar la carga en la nueva moneda.",
  "sync.result.fuelMotorcycleMismatch":
    "La carga corresponde a otra motocicleta. Avisa a tu supervisor para revisarla.",
  "sync.result.fuelEfficiencyReview":
    "La carga se guardó para revisión del rendimiento. Puedes cerrar tu jornada y avisar a tu supervisor.",
  "sync.result.fuelEventNotVoidable":
    "Esta carga necesita una corrección autorizada. Pide apoyo a tu supervisor.",
  "sync.result.ovitrapPointInaccessible":
    "El punto no está disponible para tu alcance. Consulta a tu supervisor.",
  "sync.result.ovitrapInaccessible":
    "La ovitrampa no está disponible para tu alcance. Consulta a tu supervisor.",
  "sync.result.ovitrapIdentityUsed":
    "Esta identidad ya se utilizó. Consulta a tu supervisor antes de corregirla.",
  "sync.result.ovitrapPointOccupied":
    "El punto ya tiene una ovitrampa activa. Consulta a tu supervisor.",
  "sync.result.ovitrapReadingExists":
    "La semana ya tiene una lectura activa. Anula la lectura anterior antes de corregirla.",
  "sync.result.ovitrapBagCodeUsed":
    "El código de bolsa ya se utilizó. Revisa el código con tu supervisor.",
  "sync.result.ovitrapBagLabelUsed":
    "Esta etiqueta de bolsa ya pertenece a otra bolsa. Tu supervisor revisará la captura.",
  "sync.result.ovitrapBagLabelUnknown":
    "Esta etiqueta de bolsa no es válida para tu organización. Escribe el código impreso o consulta a tu supervisor.",
  "sync.result.ovitrapBagLabelMismatch":
    "La etiqueta escaneada y el código escrito no coinciden. Revisa el código impreso.",
  "sync.result.ovitrapCatalogItemUnknown":
    "La opción no pertenece al catálogo descargado. Consulta a tu supervisor.",
  "sync.result.ovitrapCatalogItemDeactivated":
    "La opción fue desactivada. Tu supervisor revisará la captura.",
  "sync.result.ovitrapCatalogVersionUnavailable":
    "No se pudo recuperar el catálogo usado. Tu supervisor revisará la captura.",
  "sync.result.ovitrapGpsUnusable":
    "La ubicación no tiene precisión suficiente. Tu supervisor revisará la captura.",
  "sync.result.ovitrapRulesUnavailable":
    "Faltan reglas válidas para esa captura. Tu supervisor la revisará.",
  "sync.result.ovitrapPointVersionUnavailable":
    "No hay una ubicación vigente del punto para esa captura. Tu supervisor la revisará.",
  "sync.result.ovitrapTooFar":
    "La captura está fuera de la distancia permitida. Tu supervisor la revisará.",
  "sync.result.ovitrapSpeedAnomaly":
    "El desplazamiento necesita revisión. Tu supervisor revisará la captura.",
  "sync.result.ovitrapVoidBlocked":
    "Hay lecturas vinculadas a esta colocación. Consulta a tu supervisor para corregirlas.",
  "sync.result.ovitrapStaleIdentity":
    "La identidad física cambió. Tu supervisor revisará la captura sin perder la evidencia.",
  "sync.result.ovitrapEvidenceRequired":
    "Falta evidencia fotográfica. Tu supervisor revisará la captura; conserva los archivos pendientes.",
  "sync.result.incidentConfigurationUnavailable":
    "El tipo de incidente o su responsable requiere configuración. Tu supervisor revisará la captura.",
  "sync.result.incidentScopeUnavailable":
    "El incidente no tiene un ámbito de trabajo verificado. Conserva la evidencia para revisión.",
  "sync.result.incidentInaccessible":
    "La referencia del incidente no está disponible dentro de tu ámbito autorizado.",
  "sync.result.incidentCommentClosed":
    "El incidente ya está cerrado; la respuesta no se agregó. Comunícate con tu supervisor.",
  "sync.result.incidentEvidenceRequired":
    "Falta evidencia verificada del incidente. Conserva los archivos pendientes; la captura requiere revisión.",
  "sync.result.causalParentPending":
    "Falta validar un registro previo. Tu supervisor debe revisar la captura conservada.",
  "sync.result.motorcycleSafetyHold":
    "La motocicleta tiene una retención de seguridad. La captura se conservó para revisión.",
  "sync.result.transferInaccessible":
    "La transferencia no está disponible dentro de tu ámbito autorizado.",
  "sync.result.transferStateConflict":
    "La transferencia requiere revisar sus registros previos. Conserva la captura y la firma.",
  "sync.result.transferEvidenceRequired":
    "Falta evidencia verificada de la transferencia. Conserva la firma y los archivos pendientes.",
  "sync.result.transferSafetyBlocked":
    "Las condiciones actuales impiden aplicar la transferencia. La captura quedó para revisión.",
  "sync.result.transferVoidBlocked":
    "La transferencia tiene efectos o registros dependientes. Consulta a tu supervisor para corregirla.",
  "sync.result.communityInaccessible":
    "La referencia de la actividad no está disponible en tu alcance de trabajo autorizado.",
  "sync.result.communityCommandConflict":
    "Esta identidad de comando pertenece a otra captura conservada. Mantén el original y contacta a tu supervisor.",
  "sync.result.communityCatalogUnavailable":
    "La configuración original del tipo de actividad no está disponible. La captura quedó en revisión.",
  "sync.result.communityCatalogDeactivated":
    "Este tipo de actividad conservado está inactivo. Tu supervisor debe revisar la captura original.",
  "sync.result.communityConfigurationUnavailable":
    "El tipo de actividad requiere un propósito de captura no compatible. Conserva la captura para revisión.",
  "sync.result.communityZoneUnavailable":
    "La versión original de la manzana no está disponible. Conserva la captura para revisión.",
  "sync.result.communityStateConflict":
    "La actividad tiene hechos conservados en conflicto. Contacta a tu supervisor antes de corregirla.",
  "sync.result.supplyInaccessible":
    "El registro de materiales no está disponible en tu ámbito de trabajo autorizado.",
  "sync.result.supplyVoidBlocked":
    "El registro tiene efectos de custodia o registros dependientes. Consulta a tu supervisor para corregirlo.",
  "sync.result.supplyAssignmentChanged":
    "La asignación cambió después de la captura. Conserva el recibo real firmado para su revisión.",
  "sync.result.supplyStateConflict":
    "Es necesario revisar registros anteriores de materiales. Conserva la captura y la firma.",
  "sync.result.supplyEvidenceRequired":
    "Falta evidencia verificada de materiales. Conserva la firma y los archivos pendientes para su revisión.",
  "sync.result.supplyTransitUnavailable":
    "Es necesario revisar el procedimiento de traslado o su evidencia. No se aplicó el uso sin verificar.",
  "sync.result.releaseInaccessible":
    "El permiso o alguna referencia no está disponible en tu alcance autorizado. Conserva la captura para consultar a tu supervisor.",
  "sync.result.releasePermitExpired":
    "El permiso no está vigente para esta captura. Conserva la evidencia y consulta a tu supervisor.",
  "sync.result.releasePermitSuspended":
    "El permiso está suspendido. Conserva la evidencia y consulta a tu supervisor.",
  "sync.result.releaseZoneInvalid":
    "La ubicación está fuera de la zona oficial autorizada. Conserva la evidencia y consulta a tu supervisor.",
  "sync.result.releaseTrainingInvalid":
    "La capacitación requerida no está vigente para esta captura. Consulta a tu supervisor.",
  "sync.result.releaseScheduleInvalid":
    "La captura no coincide con una tarea de liberación autorizada. Conserva la evidencia para su revisión.",
  "sync.result.releaseLotBlocked":
    "El lote no cumple las condiciones para la liberación. Conserva la evidencia y consulta a tu supervisor.",
  "sync.result.releaseStockUnavailable":
    "No hay existencias verificadas disponibles en tu custodia para esta captura. Conserva el recibo y consulta a tu supervisor.",
  "sync.result.releaseGpsUnusable":
    "Falta una ubicación con precisión suficiente. Conserva la captura y consulta a tu supervisor.",
  "sync.result.releaseConfigurationUnavailable":
    "Falta configuración vigente para validar la liberación. Conserva la captura y consulta a tu supervisor.",
  "sync.result.releaseDeviceUnavailable":
    "El dispositivo de liberación o su lote de origen no está disponible para esta captura. Consulta a tu supervisor.",
  "sync.result.releaseEvidenceRequired":
    "Falta evidencia verificada de la liberación. Conserva los archivos pendientes y consulta a tu supervisor.",
  "sync.result.releaseVoidBlocked":
    "El consumo físico debe conservarse. Consulta a tu supervisor para corregir el registro.",
  "sync.result.releaseTransitReviewRequired":
    "La evidencia del traslado requiere una revisión autorizada. La captura se conservó sin aplicar el consumo.",
  "sync.result.sampleInaccessible":
    "La muestra o su origen no están disponibles con tu acceso actual. Consulta a tu supervisor.",
  "sync.result.sampleConfigurationUnavailable":
    "Falta un método o catálogo verificado para esta muestra. Conserva la captura y consulta al laboratorio.",
  "sync.result.sampleSourceUnavailable":
    "El origen de la muestra ya no es válido para esta captura. Conserva el registro y consulta a tu supervisor.",
  "sync.result.sampleStateConflict":
    "La muestra tiene otro registro confirmado. Actualiza la información antes de volver a intentar.",
  "sync.result.sampleEvidenceRequired":
    "Falta evidencia verificada de la muestra. Conserva los archivos pendientes y consulta a tu supervisor.",
  "sync.result.sampleVoidBlocked":
    "La muestra tiene registros que deben conservarse. Consulta al laboratorio para corregir su origen.",
} as const satisfies AreaCatalog<"sync">;
