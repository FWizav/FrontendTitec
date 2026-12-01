// ============================================================================
// modules/catalogo/components/CatalogoPlaceholder.tsx
// ----------------------------------------------------------------------------
// Grupo 2 — Catálogo de eventos.
// Buscador avanzado de eventos futuros y pasados (promociones, reseñas
// resumidas, entradas disponibles). NO crea/modifica/elimina eventos.
//
// Intenta traer los eventos en el servidor (carga rápida). Si falla, NO deja
// un error fijo en el HTML: le pasa `null` a CatalogoVista, que los vuelve a
// pedir desde el navegador con reintentos (sin necesidad de apretar F5).
// ============================================================================

import { buscarEventos } from "../api";
import type { Evento } from "../types";
import CatalogoVista from "./CatalogoVista";

export default async function CatalogoPlaceholder() {
    let eventos: Evento[] | null = null;
    try {
        // En el servidor se hace solo 1 reintento para no demorar el render;
        // si falla, el navegador sigue intentando.
        eventos = await buscarEventos({}, { intentos: 2 });
    } catch (error) {
        console.error("Catálogo: no se pudieron cargar los eventos en el servidor:", error);
    }

    return <CatalogoVista eventos={eventos} generadoEn={Date.now()} />;
}
