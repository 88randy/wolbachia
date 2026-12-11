import type { AreaCatalog } from "../area.ts";
export const notifications = {
  "notifications.page.title": "Notificaciones",
  "notifications.tabs.inbox": "Avisos",
  "notifications.tabs.preferences": "Preferencias",
  "notifications.page.purpose": "Revisa tus avisos y elige cómo recibirlos.",
  "notifications.page.all": "Ver todas las notificaciones",
  "notifications.page.denied":
    "Tu alcance no permite abrir la bandeja. Pide acceso al administrador.",
  "notifications.page.offline": "Estás sin conexión. Reconéctate para guardar cambios.",
  "notifications.inbox.unread": "Sin leer",
  "notifications.inbox.empty": "No tienes avisos. Aparecerán aquí cuando los recibas.",
  "notifications.inbox.read": "Leídas",
  "notifications.inbox.total": "Sin leer: {count}",
  "notifications.inbox.unknown": "Tienes una actualización. Revisa el registro disponible.",
  "notifications.inbox.mark": "Marcar como leída",
  "notifications.inbox.markAll": "Marcar todas como leídas",
  "notifications.inbox.saved": "Cambios guardados.",
  "notifications.inbox.failed":
    "No se guardó el cambio. Se restauró el estado anterior. Puedes reintentar.",
  "notifications.inbox.unavailable": "El registro no está disponible con tu acceso actual.",
  "notifications.inbox.open": "Abrir registro",
  "notifications.inbox.voided": "Registro anulado",
  "notifications.column.message": "Aviso",
  "notifications.column.date": "Recibida",
  "notifications.column.status": "Estado",
  "notifications.filter.kind": "Tipo",
  "notifications.filter.unread": "Lectura",
  "notifications.kind.critical": "Críticos",
  "notifications.kind.incident": "Incidentes",
  "notifications.kind.training": "Capacitación",
  "notifications.kind.system": "Sistema",
  "notifications.preferences.title": "Preferencias por tipo",
  "notifications.preferences.inApp": "En la app",
  "notifications.preferences.email": "Correo electrónico",
  "notifications.preferences.required":
    "Canal obligatorio por la política de notificaciones. Permanece activado.",
  "notifications.preferences.readOnly":
    "Puedes consultar las preferencias. Pide al administrador el permiso para cambiarlas.",
  "notifications.message.incidentCreated": "Se registró un incidente.",
  "notifications.message.fieldEventRejected":
    "Una captura fue rechazada. Revisa el registro disponible.",
  "notifications.message.fieldEventInReview":
    "Una captura está en revisión. Revisa el registro disponible.",
  "notifications.message.fieldCriticalEvent":
    "Una captura requiere atención prioritaria. Revisa el registro disponible.",
  "notifications.message.incidentComment": "Hay una actualización en un incidente.",
  "notifications.message.incidentReassigned": "Cambió la asignación de un incidente.",
  "notifications.message.incidentSeverityChanged": "Cambió la gravedad de un incidente.",
  "notifications.message.incidentClosed": "Se cerró un incidente.",
  "notifications.message.incidentEscalated": "Se escaló un incidente.",
  "notifications.message.incidentCriticalSource": "Una captura requiere atención prioritaria.",
  "notifications.message.incidentCriticalReview": "Una revisión requiere atención prioritaria.",
  "notifications.message.incidentSevereFault":
    "Una falla de motocicleta requiere atención prioritaria.",
  "notifications.message.certificationExpired": "Venció una certificación de capacitación.",
  "notifications.message.thirdAdverse": "Una evaluación requiere seguimiento de recursos humanos.",
  "notifications.message.system": "Hay una actualización del sistema.",
  "notifications.message.exportReady": "Tu archivo oficial está listo.",
  "notifications.message.exportFailed": "No se pudo preparar tu archivo oficial.",
  "notifications.message.shiftObserved":
    "Tu jornada volvió con una observación. Respóndela desde el teléfono.",
  "notifications.message.shiftApproved": "Tu jornada fue aprobada.",
  "notifications.message.shiftReplyReceived":
    "El repartidor respondió a una observación de jornada.",
  "notifications.message.relocationPending": "Hay una propuesta de reubicación por decidir.",
  "notifications.message.relocationDecided": "Tu propuesta de reubicación ya tiene decisión.",
  "notifications.message.permitSuspended": "Se suspendió un permiso de liberación.",
  "notifications.message.deviceNotUploading": "Un teléfono lleva tiempo sin enviar información.",
  "notifications.message.arcoResponseDue":
    "Se acerca el plazo de respuesta de una solicitud ARCO.",
  "notifications.message.arcoFulfilmentDue":
    "Se acerca el plazo de cumplimiento de una solicitud ARCO.",
} as const satisfies AreaCatalog<"notifications">;
