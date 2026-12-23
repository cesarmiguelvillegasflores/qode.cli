import { isToolCallEventType } from "@earendil-works/pi-coding-agent";
import type { ToolCallEvent } from "@earendil-works/pi-coding-agent";
import { escapar } from "../../comun/texto.ts";
import { esPeligroso } from "./peligrosos.ts";
import { ubicar } from "./rutas.ts";
import { textos } from "./textos.ts";

export interface Solicitud {
    pregunta: string;
    detalle: string;
    // Pregunta aunque haya permiso de sesión, y no ofrece concederlo.
    siempre: boolean;
}

// Pi ya dibuja el contenido de write y el diff de edit encima del diálogo.
function solicitarArchivo(
    herramienta: "write" | "edit",
    ruta: string,
    proyecto: string,
): Solicitud {
    // Si el archivo no existe, edit prueba otras grafías del nombre y podría
    // acabar en uno distinto del que se comprueba aquí.
    const ubicacion = ubicar(ruta, proyecto, {
        debeExistir: herramienta === "edit",
    });
    const detalle = escapar(ruta);

    switch (ubicacion.tipo) {
        case "dentro":
            return { pregunta: textos().permitir(herramienta), detalle, siempre: false };
        case "fuera":
            return {
                pregunta: textos().fuera(herramienta),
                detalle:
                    ubicacion.destino === ruta
                        ? detalle
                        : `${detalle}\n→ ${escapar(ubicacion.destino)}`,
                siempre: true,
            };
        case "incierta":
            return {
                pregunta: textos().incierta(herramienta),
                detalle,
                siempre: true,
            };
    }
}

export function crearSolicitud(e: ToolCallEvent, proyecto: string): Solicitud {
    if (isToolCallEventType("write", e)) {
        return solicitarArchivo("write", e.input.path, proyecto);
    }
    if (isToolCallEventType("edit", e)) {
        return solicitarArchivo("edit", e.input.path, proyecto);
    }
    if (isToolCallEventType("bash", e)) {
        const siempre = esPeligroso(e.input.command);
        return {
            pregunta: siempre ? textos().peligroso : textos().permitir("bash"),
            detalle: `$ ${escapar(e.input.command)}`,
            siempre,
        };
    }
    return {
        pregunta: textos().permitir(escapar(e.toolName)),
        detalle: escapar(JSON.stringify(e.input, null, 2)),
        siempre: false,
    };
}
