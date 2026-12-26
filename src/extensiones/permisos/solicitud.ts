import { relative, sep } from "node:path";
import { isToolCallEventType } from "@earendil-works/pi-coding-agent";
import type { ToolCallEvent } from "@earendil-works/pi-coding-agent";
import { HERRAMIENTA_PLAN } from "../../comun/modo.ts";
import { HERRAMIENTA_PREGUNTA } from "../../comun/pregunta.ts";
import { ejecutaComandos } from "../../comun/shell.ts";
import { HERRAMIENTA_TAREAS } from "../../comun/tareas.ts";
import { escapar } from "../../comun/texto.ts";
import type { Clase } from "./decision.ts";
import { ARCHIVO_PERMISOS } from "./guardados.ts";
import { esPeligroso } from "./peligrosos.ts";
import { raizReal, ubicar } from "./rutas.ts";
import type { Ubicacion } from "./rutas.ts";
import { esSensible, nombraSensible } from "./sensibles.ts";
import { esSoloLectura } from "./soloLectura.ts";
import { textos } from "./textos.ts";

export interface Solicitud {
    clase: Clase;
    pregunta: string;
    detalle: string;
}

type Llamada = Pick<ToolCallEvent, "toolName" | "input">;

// Además de leer, estas no cambian nada: present_plan y ask_user solo le preguntan al usuario
// y update_todos solo cambia la lista que él ve.
const LIBRES = new Set(["find", "ls", HERRAMIENTA_PLAN, HERRAMIENTA_PREGUNTA, HERRAMIENTA_TAREAS]);

// Carpetas del proyecto desde las que se ejecuta código sin pasar por bash: los
// hooks de Git y las extensiones de Pi.
const CON_CODIGO = new Set([".git", ".pi"]);

// La ruta escrita y, si es otra (un enlace), a la que lleva.
function detallar(ruta: string, ubicacion: Ubicacion) {
    const detalle = escapar(ruta);
    return ubicacion.tipo === "incierta" || ubicacion.destino === ruta
        ? detalle
        : `${detalle}\n→ ${escapar(ubicacion.destino)}`;
}

function llevaAClaves(ruta: string, ubicacion: Ubicacion) {
    return esSensible(ruta) || (ubicacion.tipo !== "incierta" && esSensible(ubicacion.destino));
}

function solicitarLectura(herramienta: "read" | "grep", ruta: string, proyecto: string): Solicitud {
    const ubicacion = ubicar(ruta, proyecto);
    return {
        clase: llevaAClaves(ruta, ubicacion) ? "claves" : "lectura",
        pregunta: textos().claves(herramienta),
        detalle: detallar(ruta, ubicacion),
    };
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
    const detalle = detallar(ruta, ubicacion);
    const t = textos();

    switch (ubicacion.tipo) {
        case "dentro": {
            const nombre = ubicacion.destino.split(sep).at(-1);
            const carpetas = relative(raizReal(proyecto), ubicacion.destino).toLowerCase().split(sep);
            return llevaAClaves(ruta, ubicacion) || nombre === ARCHIVO_PERMISOS || carpetas.some((c) => CON_CODIGO.has(c))
                ? { clase: "editarDelicado", pregunta: t.delicado(herramienta), detalle }
                : { clase: "editar", pregunta: t.permitir(herramienta), detalle: escapar(ruta) };
        }
        case "fuera":
            return { clase: "editarFuera", pregunta: t.fuera(herramienta), detalle };
        case "incierta":
            return { clase: "editarFuera", pregunta: t.incierta(herramienta), detalle };
    }
}

function solicitarComando(herramienta: string, comando: string): Solicitud {
    const t = textos();
    const detalle = `$ ${escapar(comando)}`;
    if (esPeligroso(comando)) {
        return { clase: "comandoPeligroso", pregunta: t.peligroso, detalle };
    }
    const lee = esSoloLectura(comando);
    if (nombraSensible(comando)) {
        return { clase: lee ? "claves" : "comandoClaves", pregunta: t.claves(herramienta), detalle };
    }
    return { clase: lee ? "comandoLectura" : "comando", pregunta: t.permitir(herramienta), detalle };
}

export function crearSolicitud(e: Llamada, proyecto: string): Solicitud {
    const evento = e as ToolCallEvent;
    if (isToolCallEventType("read", evento)) {
        return solicitarLectura("read", evento.input.path, proyecto);
    }
    if (isToolCallEventType("grep", evento)) {
        const { path = ".", glob = "" } = evento.input;
        const solicitud = solicitarLectura("grep", path, proyecto);
        return nombraSensible(glob)
            ? { ...solicitud, clase: "claves", detalle: `${escapar(path)} (${escapar(glob)})` }
            : solicitud;
    }
    if (isToolCallEventType("write", evento)) {
        return solicitarArchivo("write", evento.input.path, proyecto);
    }
    if (isToolCallEventType("edit", evento)) {
        return solicitarArchivo("edit", evento.input.path, proyecto);
    }
    // bash_background es el mismo comando sin esperar: se pide como el de bash.
    if (ejecutaComandos(e.toolName)) {
        return solicitarComando(e.toolName, String((e.input as { command?: unknown }).command ?? ""));
    }
    return {
        clase: LIBRES.has(e.toolName) ? "lectura" : e.toolName === "powershell" ? "comando" : "otra",
        pregunta: textos().permitir(escapar(e.toolName)),
        detalle: escapar(JSON.stringify(e.input, null, 2)),
    };
}
