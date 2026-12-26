#!/usr/bin/env node
import { EventEmitter } from "node:events";
import { main } from "@earendil-works/pi-coding-agent";
import { activity } from "./extensions/activity/index.ts";
import { shortcuts } from "./extensions/shortcuts/index.ts";
import { help } from "./extensions/help/index.ts";
import { bar } from "./extensions/topbar/index.ts";
import { search } from "./extensions/search/index.ts";
import { welcome } from "./extensions/welcome/index.ts";
import { changes } from "./extensions/changes/index.ts";
import { chat } from "./extensions/chat/index.ts";
import { commands } from "./extensions/commands/index.ts";
import { farewell } from "./extensions/farewell/index.ts";
import { editor } from "./extensions/editor/index.ts";
import { workflow } from "./extensions/workflow/index.ts";
import { language } from "./extensions/language/index.ts";
import { images } from "./extensions/images/index.ts";
import { start } from "./extensions/startup/index.ts";
import { sidebar } from "./extensions/sidebar/index.ts";
import { lazygit } from "./extensions/lazygit/index.ts";
import { clear } from "./extensions/clear/index.ts";
import { modes } from "./extensions/modes/index.ts";
import { panels } from "./extensions/panels/index.ts";
import { permissions } from "./extensions/permissions/index.ts";
import { questions } from "./extensions/questions/index.ts";
import { processes } from "./extensions/processes/index.ts";
import { reasoning } from "./extensions/reasoning/index.ts";
import { sessions } from "./extensions/sessions/index.ts";
import { tasks } from "./extensions/tasks/index.ts";
import { argumentsWithThemes, themes } from "./extensions/themes/index.ts";
import pkg from "../package.json" with { type: "json" };

const args = process.argv.slice(2);

// Cada extensión escucha los avisos de las demás (el de idioma, casi todas), y a
// partir de diez oyentes Node escribe un aviso de fuga encima de la interfaz.
EventEmitter.defaultMaxListeners = 50;

// Pi avisa al empezar de su versión nueva y propone `pi update`, pero la que usa qode
// es una dependencia suya: se actualiza con él.
process.env["PI_SKIP_VERSION_CHECK"] = "1";

if (args[0] === "-v" || args[0] === "--version") {
    console.log(`${pkg.name} - ${pkg.version}`);
} else {
    await main(argumentsWithThemes(args), {
        extensionFactories: [
            // La primera: fija el idioma con el que se registran las demás.
            language,
            permissions,
            search,
            questions,
            themes,
            panels,
            // Después de los paneles, porque dibuja por fuera de lo que ellos
            // hacen con el sitio del editor, y antes de las que leen teclas: en
            // la portada tiene que verlas primero.
            chat,
            activity,
            start(pkg.version),
            bar,
            sidebar,
            reasoning,
            modes,
            workflow,
            tasks,
            processes,
            changes,
            lazygit,
            sessions,
            editor,
            images,
            welcome,
            // Antes que el menú de comandos, que también ejecuta /hotkeys: debe
            // ver la tecla que lo abre.
            shortcuts,
            commands,
            help,
            clear,
            // La última: escribe en la terminal cuando las demás ya la soltaron.
            farewell,
        ],
    });
}
