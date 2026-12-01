"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import type { Evento } from "../types";
import { buscarEventos, INTENTOS_CATALOGO } from "../api";
import EventoCard from "./EventoCard";
import FiltrosMenu, {
    FILTROS_MENU_INICIALES,
    type FiltrosMenuState,
} from "./FiltrosMenu";
import { poppins, inter } from "../styles/fonts";
import { esPasado } from "../formato";
import styles from "../styles/catalogo.module.css";

interface CatalogoVistaProps {
    /** Eventos traídos en el servidor, o `null` si allá falló la carga. */
    eventos: Evento[] | null;
    /** Momento (ms) en que el servidor generó `eventos`. */
    generadoEn?: number;
}

const EVENTOS_POR_PAGINA = 6;

// Cada cuánto se refresca el listado en segundo plano (solo con la pestaña visible).
const INTERVALO_REFRESCO_MS = 30_000;
// Si los datos del servidor tienen más de esto (ej. vienen de la caché de navegación
// de Next), se piden de nuevo apenas se abre la página.
const ANTIGUEDAD_MAX_DATOS_MS = 5_000;

type EstadoCarga = "listo" | "cargando" | "error";

function normalizarTexto(texto: string): string {
    return texto
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

export default function CatalogoVista({ eventos: eventosIniciales, generadoEn }: CatalogoVistaProps) {
    const [eventos, setEventos] = useState<Evento[]>(eventosIniciales ?? []);
    const [estadoCarga, setEstadoCarga] = useState<EstadoCarga>(
        eventosIniciales ? "listo" : "cargando"
    );
    const [busqueda, setBusqueda] = useState("");
    const [filtros, setFiltros] = useState<FiltrosMenuState>(FILTROS_MENU_INICIALES);
    const [pagina, setPagina] = useState(1);

    const cargaEnCurso = useRef(false);
    const hayDatos = useRef(eventosIniciales !== null);

    /**
     * Pide los eventos al catálogo desde el navegador.
     * - silencioso = false: muestra "Cargando…" y, si falla, el error con botón Reintentar.
     * - silencioso = true: refresco en segundo plano; si falla, se mantiene lo que ya se ve.
     */
    const cargarEventos = useCallback(async (silencioso: boolean) => {
        if (cargaEnCurso.current) return;
        cargaEnCurso.current = true;
        if (!silencioso) setEstadoCarga("cargando");
        try {
            const nuevos = await buscarEventos({}, { intentos: INTENTOS_CATALOGO });
            setEventos(nuevos);
            hayDatos.current = true;
            setEstadoCarga("listo");
        } catch (error) {
            console.error("Catálogo: no se pudieron cargar los eventos:", error);
            // Solo se muestra el error si no hay nada que mostrar
            if (!silencioso || !hayDatos.current) setEstadoCarga("error");
        } finally {
            cargaEnCurso.current = false;
        }
    }, []);

    // 1. Al abrir la página: si el servidor no pudo traer los eventos, se piden desde
    //    el navegador; si los datos vienen viejos (caché de navegación), se refrescan.
    useEffect(() => {
        if (eventosIniciales === null) {
            cargarEventos(false);
        } else if (!generadoEn || Date.now() - generadoEn > ANTIGUEDAD_MAX_DATOS_MS) {
            cargarEventos(true);
        }
        // Solo al montar
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // 2. Refresco automático: al volver a la pestaña y cada 30 s mientras esté visible.
    //    Así aparecen los eventos nuevos (y se recupera de un error) sin apretar F5.
    useEffect(() => {
        const refrescar = () => {
            if (document.visibilityState === "visible") {
                cargarEventos(hayDatos.current);
            }
        };
        const intervalo = window.setInterval(refrescar, INTERVALO_REFRESCO_MS);
        document.addEventListener("visibilitychange", refrescar);
        window.addEventListener("focus", refrescar);
        return () => {
            window.clearInterval(intervalo);
            document.removeEventListener("visibilitychange", refrescar);
            window.removeEventListener("focus", refrescar);
        };
    }, [cargarEventos]);

    const handleBusquedaChange = (nuevoTexto: string) => {
        setBusqueda(nuevoTexto);
        setPagina(1);
    };

    const handleFiltrosChange = (nuevosFiltros: FiltrosMenuState) => {
        setFiltros(nuevosFiltros);
        setPagina(1);
    };

    const handleLimpiarTodo = () => {
        setBusqueda("");
        setFiltros(FILTROS_MENU_INICIALES);
        setPagina(1);
    };

    // Orden de aplicación: búsqueda → filtros → orden "mejor valorados"
    const eventosFiltrados = useMemo(() => {
        const termino = normalizarTexto(busqueda.trim());

        let resultado = eventos.filter((evento) => {
            // 1. Filtro por búsqueda
            if (termino) {
                const titulo = normalizarTexto(evento.nombre_evento);
                if (!titulo.includes(termino)) {
                    return false;
                }
            }

            // 2. Filtros de menú
            // a / b: Estado temporal
            if (filtros.estadoTemporal === "proximos" && esPasado(evento)) {
                return false;
            }
            if (filtros.estadoTemporal === "pasados" && !esPasado(evento)) {
                return false;
            }

            // c: Gratuitos
            if (filtros.gratuitos && evento.tipo_evento !== "gratuito") {
                return false;
            }

            // d: Rango de precio
            if (filtros.rangoPrecioActivo) {
                const min = filtros.precioMin.trim();
                const max = filtros.precioMax.trim();
                if (min !== "" && evento.precio_final_evento < Number(min)) {
                    return false;
                }
                if (max !== "" && evento.precio_final_evento > Number(max)) {
                    return false;
                }
            }

            return true;
        });

        // 3. Orden temporal / mejor valorados
        if (filtros.mejorValorados) {
            resultado = [...resultado].sort((a, b) => {
                const aSinResenas = a.total_resenas === 0;
                const bSinResenas = b.total_resenas === 0;
                if (aSinResenas && !bSinResenas) return 1;
                if (!aSinResenas && bSinResenas) return -1;
                if (aSinResenas && bSinResenas) return 0;
                return b.promedio_calificacion - a.promedio_calificacion;
            });
        } else {
            resultado = [...resultado].sort((a, b) => {
                const fechaA = new Date(a.fecha_evento).getTime();
                const fechaB = new Date(b.fecha_evento).getTime();
                if (filtros.estadoTemporal === "pasados") {
                    return fechaB - fechaA; // Descendente (más reciente primero)
                }
                return fechaA - fechaB; // Ascendente (más próximo primero)
            });
        }

        return resultado;
    }, [eventos, busqueda, filtros]);

    // 4. Paginación
    const totalPaginas = Math.ceil(eventosFiltrados.length / EVENTOS_POR_PAGINA);
    const eventosPaginados = useMemo(() => {
        const inicio = (pagina - 1) * EVENTOS_POR_PAGINA;
        return eventosFiltrados.slice(inicio, inicio + EVENTOS_POR_PAGINA);
    }, [eventosFiltrados, pagina]);

    // Si un refresco deja menos páginas que la actual, volver a la última existente
    useEffect(() => {
        if (totalPaginas > 0 && pagina > totalPaginas) setPagina(totalPaginas);
    }, [pagina, totalPaginas]);

    const textoContador =
        eventosFiltrados.length === 1 ? "1 evento" : `${eventosFiltrados.length} eventos`;

    let textoSinResultados = "No encontramos eventos con esos filtros.";
    if (!busqueda && !filtros.gratuitos && !filtros.rangoPrecioActivo && !filtros.mejorValorados) {
        if (filtros.estadoTemporal === "proximos") {
            textoSinResultados = "No hay eventos próximos disponibles.";
        } else if (filtros.estadoTemporal === "pasados") {
            textoSinResultados = "No hay registro de eventos pasados.";
        }
    }

    return (
        <div className={`${styles.catalogo} ${poppins.variable} ${inter.variable}`}>
            <h1 className={styles.titulo}>Catálogo de eventos</h1>

            {/* Barra superior con FiltrosMenu y Buscador */}
            <div className={styles.barraSuperior}>
                <FiltrosMenu filtros={filtros} onChange={handleFiltrosChange} />

                <div className={styles.buscadorContenedor}>
                    <span className={styles.buscadorIcono}>
                        <svg
                            width="20"
                            height="20"
                            viewBox="0 0 20 20"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <circle cx="8.5" cy="8.5" r="5.5" />
                            <line x1="12.5" y1="12.5" x2="17" y2="17" />
                        </svg>
                    </span>
                    <input
                        type="search"
                        value={busqueda}
                        onChange={(e) => handleBusquedaChange(e.target.value)}
                        placeholder="Buscar eventos por nombre…"
                        aria-label="Buscar eventos"
                        className={styles.buscadorInput}
                    />
                </div>
            </div>

            {estadoCarga === "cargando" && (
                <div className={styles.sinResultados} role="status" aria-live="polite">
                    <p className={styles.textoSinResultados}>Cargando eventos…</p>
                </div>
            )}

            {estadoCarga === "error" && (
                <div className={styles.errorCarga} role="alert">
                    <p className={styles.errorCargaTexto}>
                        No pudimos cargar los eventos. Seguiremos intentando automáticamente.
                    </p>
                    <button
                        type="button"
                        onClick={() => cargarEventos(false)}
                        className={styles.botonReset}
                    >
                        Reintentar
                    </button>
                </div>
            )}

            {estadoCarga === "listo" && (
                <>
                    {/* Contador de eventos */}
                    <p className={styles.contadorEventos}>{textoContador}</p>

                    {/* Grilla de eventos o Bloque sin resultados */}
                    {eventosFiltrados.length === 0 ? (
                        <div className={styles.sinResultados}>
                            <p className={styles.textoSinResultados}>
                                {textoSinResultados}
                            </p>
                            {textoSinResultados === "No encontramos eventos con esos filtros." && (
                                <button
                                    type="button"
                                    onClick={handleLimpiarTodo}
                                    className={styles.botonReset}
                                >
                                    Limpiar filtros
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            <div className={styles.grilla}>
                                {eventosPaginados.map((evento) => (
                                    <EventoCard key={evento.id_evento} evento={evento} />
                                ))}
                            </div>

                            {/* Paginación (oculta si hay 1 sola página o menos) */}
                            {totalPaginas > 1 && (
                                <div className={styles.paginacion}>
                                    <button
                                        type="button"
                                        onClick={() => setPagina((p) => Math.max(1, p - 1))}
                                        disabled={pagina <= 1}
                                        aria-label="Página anterior"
                                        className={styles.botonPaginacion}
                                    >
                                        ←
                                    </button>
                                    <span className={styles.textoPaginacion}>
                                        Página {pagina} de {totalPaginas}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                                        disabled={pagina >= totalPaginas}
                                        aria-label="Página siguiente"
                                        className={styles.botonPaginacion}
                                    >
                                        →
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </>
            )}
        </div>
    );
}
