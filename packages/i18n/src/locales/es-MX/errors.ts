/** Mexican Spanish messages of the `errors` area. Source of the `errors.*` key list. */
import type { AreaCatalog } from "../area.ts";

export const errors = {
  // API errors: the API returns `code` + `params`, never text
  "errors.api.immutableCode":
    "El código no se puede cambiar. Anula la motocicleta y crea otra con el código correcto.",
  "errors.api.motorcycleNotBlocked":
    "La motocicleta ya está desbloqueada. Actualiza la lista para ver su estado.",
  "errors.api.motorcycleInUse":
    "La motocicleta tiene una jornada abierta. Cierra la jornada antes de anularla.",
  "errors.api.duplicateCode":
    "Ese código ya está registrado. Usa otro código e inténtalo de nuevo.",
  "errors.api.generic": "No pudimos completar la acción. Inténtalo de nuevo.",
  "errors.api.network": "No hay conexión. Revisa tu señal e inténtalo de nuevo.",
  "errors.api.validation": "Hay datos que no son válidos. Revisa los campos marcados y corrígelos.",
  "errors.api.notFound": "No encontramos lo que buscas. Regresa e inténtalo de nuevo.",
  "errors.api.permissionDenied":
    "No tienes permiso para hacer esto. Pídele acceso a tu supervisor.",
  "errors.api.blocked": "Esta acción está bloqueada por ahora. Quien puede desbloquearla: {role}.",
  "errors.api.sessionRevoked": "Tu sesión terminó. Inicia sesión de nuevo para continuar.",
  "errors.api.rangeTooLong":
    "El periodo es demasiado largo: el máximo es de 366 días. Acorta las fechas de inicio y fin.",
  "errors.api.rateLimited":
    "Hiciste muchas solicitudes seguidas. Espera un momento e inténtalo de nuevo.",
  "errors.api.serverError":
    "Algo falló de nuestro lado. Inténtalo en unos minutos; si sigue igual, avisa a soporte.",
  "errors.api.motorcycleRevisionConflict":
    "La motocicleta cambi?. Actualiza la información e intenta de nuevo.",
  "errors.api.motorcycleFaultNotOpen":
    "La falla ya no est? pendiente. Actualiza la información para continuar.",
  "errors.api.motorcycleInspectionRequired":
    "La motocicleta necesita una inspección autorizada. Pide apoyo a tu supervisor.",
  "errors.upload.contentMismatch":
    "El contenido del archivo no coincide con su tipo. Selecciona el archivo original.",
  "errors.upload.invalidPdf": "El PDF no es válido o está dañado. Selecciona otro archivo.",
  "errors.upload.pdfEncrypted":
    "El PDF está protegido con contraseña. Quita la protección y vuelve a cargarlo.",
  "errors.upload.typeNotAllowed": "Este tipo de archivo no se acepta aquí. Usa PDF, JPEG o PNG.",
  "errors.upload.tooLarge": "El archivo supera el límite de {max}. Selecciona uno más ligero.",
} as const satisfies AreaCatalog<"errors">;
