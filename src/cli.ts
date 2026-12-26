#!/usr/bin/env node
import { EventEmitter } from "node:events";
import { main } from "@earendil-works/pi-coding-agent";
import { actividad } from "./extensions/activity/index.ts";
import { atajos } from "./extensions/shortcuts/index.ts";
import { ayuda } from "./extensions/help/index.ts";
import { barra } from "./extensions/topbar/index.ts";
import { busqueda } from "./extensions/search/index.ts";
import { bienvenida } from "./extensions/welcome/index.ts";
import { cambios } from "./extensions/changes/index.ts";
import { chat } from "./extensions/chat/index.ts";
import { comandos } from "./extensions/commands/index.ts";
import { despedida } from "./extensions/farewell/index.ts";
import { editor } from "./extensions/editor/index.ts";
import { flujo } from "./extensions/workflow/index.ts";
import { idioma } from "./extensions/language/index.ts";
import { imagenes } from "./extensions/images/index.ts";
import { inicio } from "./extensions/startup/index.ts";
import { lateral } from "./extensions/sidebar/index.ts";
import { lazygit } from "./extensions/lazygit/index.ts";
import { limpiar } from "./extensions/clear/index.ts";
import { modos } from "./extensions/modes/index.ts";
import { paneles } from "./extensions/panels/index.ts";
import { permisos } from "./extensions/permissions/index.ts";
import { preguntas } from "./extensions/questions/index.ts";
import { procesos } from "./extensions/processes/index.ts";
import { razonamiento } from "./extensions/reasoning/index.ts";
import { sesiones } from "./extensions/sessions/index.ts";
import { tareas } from "./extensions/tasks/index.ts";
import { argumentosConTemas, temas } from "./extensions/themes/index.ts";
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
