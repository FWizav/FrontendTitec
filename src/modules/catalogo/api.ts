// ============================================================================
// modules/catalogo/api.ts
// Recordatorio de alcance: el catálogo SOLO busca/lista/consulta eventos.
// ============================================================================

import { GATEWAY_URL } from "@/lib/env";
import type { Evento, FiltrosEventos, RespuestaLista, RespuestaDetalle, ResumenResenas, RespuestaResenas } from "./types";
import { eventosPrueba } from "./datosPrueba";
import resenasPrueba from "./resenasPrueba.json";

// Cambiar a false cuando el backend esté funcionando.
const USAR_DATOS_PRUEBA = false;

// Simulación de la integración con Reseñas (Grupo 6).
const USAR_DATOS_PRUEBA_RESENAS = false;

const BASE_PATH = "/api/catalogo/eventos";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Opciones de reintento para las llamadas al catálogo. */
export interface OpcionesConsulta {
    /**
     * Cantidad total de intentos (1 = sin reintentos). Por defecto: 1, igual que antes,
     * para que otros módulos que usan estas funciones (ej. Promociones usa buscarEventos)
     * no cambien su comportamiento. Las páginas del catálogo piden los reintentos explícitamente.
     */
    intentos?: number;
}

/** Reintentos que usan las páginas del catálogo desde el navegador. */
export const INTENTOS_CATALOGO = 3;

// El API Gateway corta a los 5 s; cada intento espera un poco más que eso.
const TIMEOUT_POR_INTENTO_MS = 6000;
// Espera entre intentos: 0,6 s, luego 1,2 s, ...
const ESPERA_BASE_REINTENTO_MS = 600;

/** Error de respuesta HTTP (para distinguir 4xx, que no se reintentan, de 5xx). */
class ErrorHttpCatalogo extends Error {
    constructor(public status: number) {
        super(`El catálogo respondió ${status}`);
    }
}

/** 4xx (excepto 408 y 429) no se arregla reintentando: ej. 404 evento inexistente. */
function esErrorDefinitivo(status: number): boolean {
    return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

function senalConTimeout(ms: number): AbortSignal | undefined {
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
        return AbortSignal.timeout(ms);
    }
    return undefined;
}

/**
 * Resuelve la URL base tanto desde el navegador (cliente) como desde Server Components
 * dentro del contenedor Docker (donde localhost:8080 no apunta al contenedor del Gateway,
 * sino que se resuelve por nombre de servicio en la red plataforma-eventos-net).
 *
 * Reintenta ante errores de red, timeouts y respuestas 5xx (ej. 504 del Gateway cuando
 * el catálogo tarda en la primera petición). Las respuestas 4xx (ej. 404 de un evento
 * que no existe) no se reintentan.
 */
async function fetchDesdeCatalogo(
    endpointPath: string,
    { intentos = 1 }: OpcionesConsulta = {}
): Promise<Response> {
    const candidatos =
        typeof window !== "undefined"
            ? [GATEWAY_URL]
            : [
                process.env.INTERNAL_GATEWAY_URL || "http://ticketu-api-gateway:8080",
                "http://catalogo-service:4000",
                "http://ms-catalogo-eventos:4000",
                GATEWAY_URL,
            ];

    let ultimoError: unknown = null;
    for (let intento = 0; intento < Math.max(1, intentos); intento++) {
        if (intento > 0) {
            await esperar(ESPERA_BASE_REINTENTO_MS * intento);
        }
        for (const base of candidatos) {
            let res: Response;
            try {
                res = await fetch(`${base}${endpointPath}`, {
                    cache: "no-store",
                    signal: senalConTimeout(TIMEOUT_POR_INTENTO_MS),
                });
            } catch (err) {
                // Error de red o timeout: probar el siguiente candidato / intento
                ultimoError = err;
                continue;
            }
            if (res.ok) return res;
            ultimoError = new ErrorHttpCatalogo(res.status);
            if (esErrorDefinitivo(res.status)) throw ultimoError;
        }
    }
    throw ultimoError ?? new Error("Error al conectar con el módulo de catálogo");
}

export async function buscarEventos(
    filtros: FiltrosEventos = {},
    opciones: OpcionesConsulta = {}
): Promise<Evento[]> {
    if (USAR_DATOS_PRUEBA) {
        await esperar(500);
        return eventosPrueba.filter((e) => {
            if (filtros.search && !e.nombre_evento.toLowerCase().includes(filtros.search.toLowerCase())) return false;
            if (filtros.category && e.categoria_evento !== filtros.category) return false;
            if (filtros.isFree !== undefined && (e.tipo_evento === "gratuito") !== filtros.isFree) return false;
            return true;
        });
    }

    const params = new URLSearchParams();
    if (filtros.search) params.set("search", filtros.search);
    if (filtros.category) params.set("category", filtros.category);
    if (filtros.isFree !== undefined) params.set("isFree", String(filtros.isFree));
    params.set("limite", "100");

    const res = await fetchDesdeCatalogo(`${BASE_PATH}?${params}`, opciones);
    const json: RespuestaLista = await res.json();
    return json.data;
}

export async function obtenerEventoPorId(
    eventoId: string,
    opciones: OpcionesConsulta = {}
): Promise<Evento> {
    if (USAR_DATOS_PRUEBA) {
        await esperar(500);
        const evento = eventosPrueba.find((e) => e.id_evento === eventoId);
        if (!evento) throw new Error("Error al obtener el evento del catálogo");
        return evento;
    }

    const res = await fetchDesdeCatalogo(`${BASE_PATH}/${encodeURIComponent(eventoId)}`, opciones);
    const json: RespuestaDetalle = await res.json();
    return json.data;
}

export async function obtenerResenasEvento(eventoId: string, limite = 3): Promise<ResumenResenas> {
    try {
        if (USAR_DATOS_PRUEBA_RESENAS) {
            await esperar(300);
            const data = (resenasPrueba as Record<string, ResumenResenas>)[eventoId];
            if (!data) {
                return { id_evento: eventoId, promedio: null, total_resenas: 0, resenas: [] };
            }
            return {
                ...data,
                resenas: data.resenas.slice(0, limite)
            };
        }

        const res = await fetchDesdeCatalogo(`${BASE_PATH}/${encodeURIComponent(eventoId)}/resenas?limite=${limite}`);
        const json: RespuestaResenas = await res.json();
        return json.data;
    } catch (error) {
        console.error("Error al obtener reseñas:", error);
        return { id_evento: eventoId, promedio: null, total_resenas: 0, resenas: [] };
    }
}
