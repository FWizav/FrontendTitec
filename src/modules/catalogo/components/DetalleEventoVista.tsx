"use client";

// ============================================================================
// modules/catalogo/components/DetalleEventoVista.tsx
// ----------------------------------------------------------------------------
// Grupo 2 — Vista del detalle de un evento (componente de cliente).
//
// Recibe el evento traído en el servidor. Si allá falló la carga (evento = null),
// lo pide desde el navegador con reintentos, mostrando "Cargando…" y, si sigue
// fallando, un botón "Reintentar" (sin necesidad de apretar F5).
//
// Bloques de OTROS módulos que se insertan aquí (su contenido es de ellos):
//   - Disponibilidad de entradas -> modules/entradas/  (Grupo 3)
// ============================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { obtenerEventoPorId, INTENTOS_CATALOGO } from "../api";
import type { Evento } from "../types";
import { formatearFechaLarga, esPasado } from "../formato";
import ImagenEvento from "./ImagenEvento";
import Estrellas from "./Estrellas";
import DisponibilidadPlaceholder from "@/modules/entradas/components/DisponibilidadPlaceholder";
import { poppins, inter } from "../styles/fonts";
import styles from "../styles/catalogo.module.css";

type EstadoCarga = "listo" | "cargando" | "error";

export default function DetalleEventoVista({
    eventoId,
    evento: eventoInicial,
}: {
    eventoId: string;
    /** Evento traído en el servidor, o `null` si allá falló la carga. */
    evento: Evento | null;
}) {
    const [evento, setEvento] = useState<Evento | null>(eventoInicial);
    const [estadoCarga, setEstadoCarga] = useState<EstadoCarga>(
        eventoInicial ? "listo" : "cargando"
    );
    const cargaEnCurso = useRef(false);

    const cargarEvento = useCallback(async () => {
        if (cargaEnCurso.current) return;
        cargaEnCurso.current = true;
        setEstadoCarga("cargando");
        try {
            setEvento(await obtenerEventoPorId(eventoId, { intentos: INTENTOS_CATALOGO }));
            setEstadoCarga("listo");
        } catch (error) {
            console.error("Error en detalle:", error);
            setEstadoCarga("error");
        } finally {
            cargaEnCurso.current = false;
        }
    }, [eventoId]);

    useEffect(() => {
        if (eventoInicial === null) cargarEvento();
        // Solo al montar
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (estadoCarga === "cargando" && !evento) {
        return (
            <div
                className={`${styles.catalogo} ${styles.detalleContenedor} ${poppins.variable} ${inter.variable}`}
            >
                <div className={styles.sinResultados} role="status" aria-live="polite">
                    <p className={styles.textoSinResultados}>Cargando evento…</p>
                </div>
            </div>
        );
    }

    if (!evento) {
        return (
            <div
                className={`${styles.catalogo} ${styles.detalleContenedor} ${poppins.variable} ${inter.variable}`}
            >
                <div className={styles.errorDetalle} role="alert">
                    <p className={styles.errorDetalleTexto}>
                        No encontramos este evento o no pudimos cargarlo.
                    </p>
                    <button
                        type="button"
                        onClick={cargarEvento}
                        className={`${styles.botonReset} ${styles.botonReintentarDetalle}`}
                    >
                        Reintentar
                    </button>
                    <Link href="/catalogo" className={styles.linkVolverError}>
                        ← Volver al catálogo
                    </Link>
                </div>
            </div>
        );
    }

    const eventoEsPasado = esPasado(evento);
    const esAgotado = evento.estado_evento === "agotado";
    const esCancelado = evento.estado_evento === "cancelado";
    const esAtenuada = esAgotado || esCancelado || eventoEsPasado;

    return (
        <div
            className={`${styles.catalogo} ${styles.detalleContenedor} ${poppins.variable} ${inter.variable}`}
        >
            {/* a. Link de volver */}
            <Link
                href="/catalogo"
                className={styles.linkVolver}
                aria-label="Volver al catálogo"
            >
                <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <line x1="19" y1="12" x2="5" y2="12" />
                    <polyline points="12 19 5 12 12 5" />
                </svg>
                <span>Volver al catálogo</span>
            </Link>

            {/* b. Imagen banner */}
            <ImagenEvento
                src={evento.imagen_evento}
                alt={evento.nombre_evento}
                alto={320}
                apagada={esAtenuada}
                className={styles.bannerImagen}
            />

            {/* c. Título h1 centrado, badge de estado y categoría */}
            <div className={styles.cabeceraDetalle}>
                <h1 className={styles.tituloDetalle}>{evento.nombre_evento}</h1>

                {(esAgotado || esCancelado || eventoEsPasado) && (
                    <span
                        className={`${styles.badgeEstadoDetalle} ${esAgotado
                            ? styles.badgeAgotado
                            : esCancelado
                                ? styles.badgeCancelado
                                : styles.badgePasado
                            }`}
                    >
                        {esAgotado
                            ? "Agotado"
                            : esCancelado
                                ? "Cancelado"
                                : "Pasado"}
                    </span>
                )}

                {evento.categoria_evento && (
                    <span className={styles.categoriaDetalle}>
                        {evento.categoria_evento.charAt(0).toUpperCase() +
                            evento.categoria_evento.slice(1)}
                    </span>
                )}

                {/* Resumen de calificación */}
                {evento.total_resenas > 0 ? (
                    <div
                        className={styles.calificacionDetalle}
                        role="img"
                        aria-label={`Calificación ${evento.promedio_calificacion.toFixed(1)} de 5, basada en ${evento.total_resenas} ${evento.total_resenas === 1 ? "reseña" : "reseñas"}`}
                    >
                        <span className={styles.estrellasContenedor}>
                            <Estrellas valor={evento.promedio_calificacion} tamano={20} />
                        </span>
                        <span className={styles.calificacionPromedio}>
                            {evento.promedio_calificacion.toFixed(1)}
                        </span>
                        <span className={styles.calificacionTotal}>
                            ({evento.total_resenas} {evento.total_resenas === 1 ? "reseña" : "reseñas"})
                        </span>
                    </div>
                ) : (
                    <span className={styles.sinCalificaciones}>Sin calificaciones aún</span>
                )}
            </div>

            {/* d. Recuadro de información */}
            <section className={styles.panelInfo} aria-label="Información del evento">
                <h2 className={styles.subtituloDetalle}>Descripción</h2>
                <p className={styles.descripcionTexto}>{evento.descripcion_evento}</p>

                <hr className={styles.separadorPanel} />

                <dl className={styles.listaDatos}>
                    <div className={styles.filaDato}>
                        <span className={styles.iconoDato}>
                            <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                            >
                                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                                <circle cx="12" cy="10" r="3" />
                            </svg>
                        </span>
                        <dt className={styles.etiquetaDato}>Lugar:</dt>
                        <dd className={styles.valorDato}>{evento.lugar_evento}</dd>
                    </div>

                    <div className={styles.filaDato}>
                        <span className={styles.iconoDato}>
                            <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                            >
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                <line x1="16" y1="2" x2="16" y2="6" />
                                <line x1="8" y1="2" x2="8" y2="6" />
                                <line x1="3" y1="10" x2="21" y2="10" />
                            </svg>
                        </span>
                        <dt className={styles.etiquetaDato}>Fecha:</dt>
                        <dd className={styles.valorDato}>
                            {formatearFechaLarga(evento.fecha_evento)}
                        </dd>
                    </div>

                    <div className={styles.filaDato}>
                        <span className={styles.iconoDato}>
                            <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                            >
                                <circle cx="12" cy="12" r="10" />
                                <polyline points="12 6 12 12 16 14" />
                            </svg>
                        </span>
                        <dt className={styles.etiquetaDato}>Horario:</dt>
                        <dd className={styles.valorDato}>{evento.hora_evento} hrs</dd>
                    </div>
                </dl>
            </section>

            {/* e. Bloque oficial de Disponibilidad, Precio y Compra del Módulo Entradas (Grupo 3) */}
            {!eventoEsPasado && !esCancelado ? (
                <div style={{ marginTop: 24, marginBottom: 24 }}>
                    <DisponibilidadPlaceholder eventoId={evento.id_evento} />
                </div>
            ) : (
                <section className={styles.seccionCompra} aria-label="Estado del evento">
                    {esCancelado ? (
                        <>
                            <div className={styles.etiquetaCanceladoPill}>
                                Evento cancelado
                            </div>
                            <p className={styles.textoEstadoAviso}>
                                Este evento fue cancelado por el organizador.
                            </p>
                        </>
                    ) : (
                        <p className={styles.textoEstadoAviso}>
                            Este evento ya se realizó.
                        </p>
                    )}
                </section>
            )}
        </div>
    );
}
