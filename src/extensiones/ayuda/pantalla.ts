import {
    LoginDialogComponent,
    ModelSelectorComponent,
    OAuthSelectorComponent,
    SessionSelectorComponent,
    SettingsSelectorComponent,
    ThinkingSelectorComponent,
    TreeSelectorComponent,
    UserMessageSelectorComponent,
} from "@earendil-works/pi-coding-agent";
import type { Component } from "@earendil-works/pi-tui";
import { Menu } from "../../comun/menu.ts";
import type { Pantalla } from "./estado.ts";

// Qué pantalla es un componente de Pi o de qode. Pi pone sus menús en el sitio
// del editor y no dice cuál es: se reconocen por su clase, que es interna de
// Pi, así que hay que revisar esto al actualizarlo. El de /mcp no se exporta y
// se reconoce por su nombre.
export function pantallaDe(componente: Component): Pantalla {
    if (componente instanceof Menu) {
        return componente.id === "comandos" || componente.id === "atajos" ? componente.id : "otra";
    }
    if (componente instanceof OAuthSelectorComponent || componente instanceof LoginDialogComponent) {
        return "login";
    }
    if (componente instanceof ModelSelectorComponent) {
        return "modelos";
    }
    if (componente instanceof ThinkingSelectorComponent) {
        return "razonamiento";
    }
    if (componente instanceof SettingsSelectorComponent) {
        return "ajustes";
    }
    if (componente instanceof SessionSelectorComponent) {
        return "sesiones";
    }
    if (componente instanceof TreeSelectorComponent || componente instanceof UserMessageSelectorComponent) {
        return "arbol";
    }
    if (componente.constructor.name === "McpManagerView") {
        return "mcp";
    }
    return "otra";
}

// La pantalla que abre un comando, para reconocer las que Pi muestra con un
// selector genérico, como la primera de /login.
const POR_COMANDO: Record<string, Pantalla> = {
    login: "login",
    logout: "login",
    model: "modelos",
    "scoped-models": "modelos",
    thinking: "razonamiento",
    settings: "ajustes",
    resume: "sesiones",
    tree: "arbol",
    fork: "arbol",
    mcp: "mcp",
};

// `texto` es lo enviado («/login» o «/login anthropic») o el nombre del comando.
export function pantallaDeComando(texto: string): Pantalla | undefined {
    const nombre = texto.trim().replace(/^\//, "").split(/\s/)[0] ?? "";
    return POR_COMANDO[nombre];
}
