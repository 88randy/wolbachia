export const closure = {
  "closure.page.title": "Cierre del cuadrante {code}",
  "closure.crumb": "Cierre",
  "closure.page.purpose":
    "Revisa todos los bloqueos antes de cerrar la versión actual del cuadrante.",
  "closure.steps.resolve": "Resolver lo que bloquea el cierre",
  "closure.steps.confirm": "Confirmar el cierre",
  "closure.readiness.title": "Preparación para el cierre",
  "closure.blocker.title": "Bloqueos pendientes",
  "closure.readiness.ready": "No quedan bloqueos. Puedes revisar y confirmar el cierre.",
  "closure.readiness.blocked":
    "Cada bloqueo debe resolverlo quien tenga el permiso indicado. Actualiza después de su resolución.",
  "closure.blocker.referenceHeader": "Referencia",
  "closure.blocker.actionsHeader": "Dónde se resuelve",
  "closure.actions.blockedByBlockers":
    "Primero resuelve los bloqueos de la lista; cada uno lo resuelve la persona de supervisión responsable. Después actualiza la preparación.",
  "closure.readiness.version": "Versión: {version} · revisión {revision}",
  "closure.actions.refresh": "Actualizar preparación",
  "closure.actions.close": "Cerrar cuadrante",
  "closure.actions.alreadyClosed": "Ya está cerrado",
  "closure.actions.confirm": "Confirmar cierre",
  "closure.confirm.title": "Cerrar esta versión del cuadrante",
  "closure.confirm.consequence":
    "Cerrar bloquea tareas y capturas nuevas hasta que alguien con permiso abra el cuadrante de nuevo con un motivo. El historial se conserva.",
  "closure.write.conflict":
    "La preparación cambió. Se actualizó la evidencia; revisa todos los bloqueos y vuelve a confirmar de forma explícita.",
  "closure.write.changed":
    "La evidencia cambió desde que abriste la confirmación. Actualiza y vuelve a revisar el cierre.",
  "closure.readiness.closed": "Esta versión del cuadrante ya está cerrada.",
  "closure.receipt.reference": "Cierre registrado: {reference}",
  "closure.receipt.audit": "Registrado por {author} · {time}",
  "closure.receipt.unknownAuthor": "Autor no disponible",
  "closure.write.offline":
    "Sin conexión. Conserva la revisión y actualiza al reconectarte antes de cerrar.",
  "closure.write.failure":
    "No se pudo confirmar el cierre. Actualiza la preparación y revisa el resultado antes de volver a intentarlo.",
  "closure.blocker.unknown": "Bloqueo pendiente: {reason}",
  "closure.blocker.removalUnconfirmed": "Retiro sin confirmar",
  "closure.blocker.removalUnrecovered": "Ovitrampa no recuperada",
  "closure.blocker.relocationPending": "Reubicación sin decisión",
  "closure.blocker.removalReviewPending": "Retiro pendiente de revisión",
  "closure.blocker.relocationReviewPending": "Reubicación pendiente de revisión",
  "closure.blocker.incidentQuadrantClosure": "Incidente que bloquea el cierre",
  "closure.receipt.recorded": "Cierre registrado.",
  "closure.blocker.taskPlanned": "Retiro programado para el {date}",
  "closure.blocker.taskNone": "Aún no hay tarea de retiro programada.",
  "closure.link.point": "Abrir punto",
  "closure.link.review": "Abrir revisión",
  "closure.link.relocation": "Abrir reubicación",
  "closure.plan.title": "Programar retiros",
  "closure.plan.description":
    "Crea una tarea de retiro por cada ovitrampa activa, para el repartidor y el día que elijas. El cuadrante se podrá cerrar cuando todas estén retiradas.",
  "closure.plan.courier": "Repartidor",
  "closure.plan.choose": "Elige un repartidor",
  "closure.plan.date": "Día del retiro",
  "closure.plan.action": "Programar retiros",
  "closure.plan.confirmTitle": "Programar el retiro de las ovitrampas",
  "closure.plan.consequence":
    "Cada ovitrampa activa del cuadrante recibe una tarea de retiro para el repartidor y el día elegidos. Si ya existen, no se duplican.",
  "closure.plan.confirm": "Programar",
  "closure.plan.done": "Retiros programados: {count}",
  "closure.plan.conflict":
    "La preparación cambió o otro repartidor ya tiene un retiro. Actualiza y revisa antes de volver a programar.",
  "closure.plan.failure": "No se pudieron programar los retiros. Actualiza e inténtalo de nuevo.",
  "closure.resolve.action": "Resolver",
  "closure.resolve.title": "Resolver ovitrampa no recuperada",
  "closure.resolve.description":
    "Registra qué pasó con la ovitrampa. El retiro original no se modifica.",
  "closure.resolve.outcome": "Resultado",
  "closure.resolve.choose": "Elige un resultado",
  "closure.resolve.recoveredLater": "Se recuperó después",
  "closure.resolve.writtenOff": "Se da por perdida",
  "closure.resolve.reason": "Motivo",
  "closure.resolve.reasonHint": "Al menos {min} caracteres.",
  "closure.resolve.submit": "Registrar resolución",
  "closure.resolve.conflict":
    "El retiro cambió. Actualiza la preparación y revisa antes de resolverlo.",
  "closure.resolve.failure": "No se pudo registrar la resolución. Inténtalo de nuevo.",
} as const;
