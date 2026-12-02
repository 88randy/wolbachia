/** Mexican Spanish messages of the `hub` area: area home pages (icon cards) and the Home dashboard. */
import type { AreaCatalog } from "../area.ts";

export const hub = {
  "hub.home.greeting": "Hola, {name}",
  "hub.home.subtitle": "Esto es lo que necesita tu atención hoy.",
  "hub.home.shortcuts": "Accesos rápidos",
  "hub.card.open": "Abrir",

  "hub.invHome.scan": "Escanea o escribe un código",
  "hub.invHome.scanHint": "Lote, pieza o traspaso: te lleva a su registro.",
  "hub.invHome.settings": "Configuración del inventario",
  "hub.invHome.warehouse": "En almacén",
  "hub.invHome.warehouseSub": "Borradores: {count}",
  "hub.invHome.conditionHolds": "Bloqueados por condiciones: {count}",
  "hub.invHome.transit": "En tránsito",
  "hub.invHome.transitSub": "Por despachar: {count}",
  "hub.invHome.openDiscrepancies": "Diferencias abiertas: {count}",
  "hub.invHome.couriers": "Con repartidores",
  "hub.invHome.couriersSub": "Planeadas: {count}",
  "hub.invHome.returnsUnavailable":
    "Las devoluciones por aceptar todavía no se consultan desde aquí.",
  "hub.invHome.used": "Bajas, últimos 7 días",
  "hub.invHome.inbox": "Pendientes",
  "hub.invHome.kindReceive": "Recibir",
  "hub.invHome.kindDispatch": "Despachar",
  "hub.invHome.kindResolve": "Resolver",
  "hub.invHome.toReceive": "Traspaso por recibir",
  "hub.invHome.toDispatch": "Traspaso por despachar",
  "hub.invHome.discrepancy": "Diferencia abierta",

  "hub.inventory.description":
    "Aquí ves el camino del material: llega, se guarda, se mueve y se entrega.",
  "hub.inventory.setup.locations.title": "Almacenes",
  "hub.inventory.setup.supplies.title": "Catálogo de insumos",

  "hub.operations.description": "Turnos, revisiones y reubicaciones del trabajo de campo.",
  "hub.operations.reviews": "Registros que necesitan una decisión.",
  "hub.operations.relocations": "Solicitudes para mover ovitrampas.",
  "hub.operations.live": "Quién está en campo ahora y por dónde.",
  "hub.operations.shifts": "Turnos cerrados y su resumen del día.",

  "hub.lab.description": "Recepción de bolsas, conteo de huevos y bajas del laboratorio.",
  "hub.lab.bags": "Recibe las bolsas que llegan de campo.",
  "hub.lab.eggCounts": "Cuenta los huevos de cada papeleta.",
  "hub.lab.writeOffs": "Desecha bolsas y material del laboratorio.",
  "hub.lab.history": "Consulta y corrige conteos anteriores.",

  "hub.people.description": "Capacitaciones y evaluaciones del personal.",
  "hub.people.trainings": "Cursos, asistentes y vigencia.",
  "hub.people.evaluations": "Observaciones en campo con su rúbrica.",

  "hub.fleet.description": "Motos, revisiones y servicios.",
  "hub.fleet.motorcycles": "Estado de cada moto, revisiones y servicios.",

  "hub.releases.description": "Permisos de liberación y sus tipos.",
  "hub.releases.records": "Liberaciones registradas, con su permiso, lote y punto en el mapa.",
  "hub.releases.devices": "Dispositivos de liberación, su lote de origen y su estado.",
  "hub.community.description": "Actividades con la comunidad: avisos, pláticas y reuniones.",
  "hub.releases.permits": "Permisos vigentes, por vencer y suspendidos.",
  "hub.releases.permitTypes": "Tipos de permiso y sus requisitos.",

  "hub.quadrants.description": "Mapa de cuadrantes, puntos y cierres.",
  "hub.notifications.description": "Avisos y alertas para ti.",
  "hub.incidents.description": "Incidencias abiertas y su seguimiento.",
  "hub.portal.summary": "Indicadores generales del programa.",
  "hub.portal.trends": "Liberaciones por semana.",
  "hub.portal.map": "Cobertura por cuadrante.",
  "hub.settings.description": "Organización, roles, teléfonos y reglas.",
  "hub.settings.incidentTypes": "Tipos de incidencia, gravedad y responsables.",
} as const satisfies AreaCatalog<"hub">;
