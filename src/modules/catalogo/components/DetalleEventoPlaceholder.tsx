// ============================================================================
// modules/catalogo/components/DetalleEventoPlaceholder.tsx
// ----------------------------------------------------------------------------
// Grupo 2 — Detalle de un evento específico dentro del catálogo.
//
// Este componente muestra datos generales del evento y, además, inserta
// tres bloques de OTROS módulos (cada uno responsable de su propio
// contenido y lógica interna):
//   - Disponibilidad de entradas -> modules/entradas/  (Grupo 3)
//   - Promociones activas        -> modules/promociones/ (Grupo 9)
//   - Reseñas del evento         -> ruta anidada /catalogo/[eventoId]/resenas (Grupo 6)
//
// El Grupo 2 decide DÓNDE se posicionan estos bloques en la página; el
// contenido y comportamiento de cada uno es responsabilidad de su propio
// grupo. Ver README.md sección 4/5 para más detalle sobre estas integraciones.
//
// Intenta traer el evento en el servidor. Si falla, NO deja un error fijo:
// DetalleEventoVista lo vuelve a pedir desde el navegador con reintentos.
// ============================================================================

import { obtenerEventoPorId } from "../api";
import type { Evento } from "../types";
import DetalleEventoVista from "./DetalleEventoVista";

export default async function DetalleEventoPlaceholder({
    eventoId,
}: {
    eventoId: string;
}) {
    let evento: Evento | null = null;

    try {
        // En el servidor solo 1 reintento para no demorar el render;
        // si falla, el navegador sigue intentando.
        evento = await obtenerEventoPorId(eventoId, { intentos: 2 });
    } catch (error) {
        console.error("Error en detalle (servidor):", error);
    }

    return <DetalleEventoVista eventoId={eventoId} evento={evento} />;
}
