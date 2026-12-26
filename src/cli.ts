#!/usr/bin/env node
import { EventEmitter } from "node:events";
import { main } from "@earendil-works/pi-coding-agent";
import { actividad } from "./extensiones/actividad/index.ts";
import { atajos } from "./extensiones/atajos/index.ts";
import { ayuda } from "./extensiones/ayuda/index.ts";
import { barra } from "./extensiones/barra/index.ts";
import { busqueda } from "./extensiones/busqueda/index.ts";
import { bienvenida } from "./extensiones/bienvenida/index.ts";
import { cambios } from "./extensiones/cambios/index.ts";
import { chat } from "./extensiones/chat/index.ts";
import { comandos } from "./extensiones/comandos/index.ts";
import { despedida } from "./extensiones/despedida/index.ts";
import { editor } from "./extensiones/editor/index.ts";
import { flujo } from "./extensiones/flujo/index.ts";
import { idioma } from "./extensiones/idioma/index.ts";
import { imagenes } from "./extensiones/imagenes/index.ts";
import { inicio } from "./extensiones/inicio/index.ts";
import { lateral } from "./extensiones/lateral/index.ts";
import { lazygit } from "./extensiones/lazygit/index.ts";
import { limpiar } from "./extensiones/limpiar/index.ts";
import { modos } from "./extensiones/modos/index.ts";
import { paneles } from "./extensiones/paneles/index.ts";
import { permisos } from "./extensiones/permisos/index.ts";
import { preguntas } from "./extensiones/preguntas/index.ts";
import { procesos } from "./extensiones/procesos/index.ts";
import { razonamiento } from "./extensiones/razonamiento/index.ts";
import { sesiones } from "./extensiones/sesiones/index.ts";
import { tareas } from "./extensiones/tareas/index.ts";
import { argumentosConTemas, temas } from "./extensiones/temas/index.ts";
import paquete from "../package.json" with { type: "json" };

const argumentos = process.argv.slice(2);

// Cada extensión escucha los avisos de las demás (el de idioma, casi todas), y a
// partir de diez oyentes Node escribe un aviso de fuga encima de la interfaz.
EventEmitter.defaultMaxListeners = 50;

// Pi avisa al empezar de su versión nueva y propone `pi update`, pero la que usa qode
// es una dependencia suya: se actualiza con él.
process.env["PI_SKIP_VERSION_CHECK"] = "1";

if (argumentos[0] === "-v" || argumentos[0] === "--version") {
    console.log(`${paquete.name} - ${paquete.version}`);
} else {
    await main(argumentosConTemas(argumentos), {
        extensionFactories: [
            // La primera: fija el idioma con el que se registran las demás.
            idioma,
            permisos,
            busqueda,
            preguntas,
            temas,
            paneles,
            // Después de los paneles, porque dibuja por fuera de lo que ellos
            // hacen con el sitio del editor, y antes de las que leen teclas: en
            // la portada tiene que verlas primero.
            chat,
            actividad,
            inicio(paquete.version),
            barra,
            lateral,
            razonamiento,
            modos,
            flujo,
            tareas,
            procesos,
            cambios,
            lazygit,
            sesiones,
            editor,
            imagenes,
            bienvenida,
            // Antes que el menú de comandos, que también ejecuta /hotkeys: debe
            // ver la tecla que lo abre.
            atajos,
            comandos,
            ayuda,
            limpiar,
            // La última: escribe en la terminal cuando las demás ya la soltaron.
            despedida,
        ],
    });
}
