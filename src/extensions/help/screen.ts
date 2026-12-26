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
import { Menu } from "../../shared/menu.ts";
import type { Screen } from "./state.ts";

// Qué pantalla es un componente de Pi o de qode. Pi pone sus menús en el sitio
// del editor y no dice cuál es: se reconocen por su clase, que es interna de
// Pi, así que hay que revisar esto al actualizarlo. El de /mcp no se exporta y
// se reconoce por su nombre.
export function screenOf(component: Component): Screen {
    if (component instanceof Menu) {
        return component.id === "commands" || component.id === "shortcuts" ? component.id : "other";
    }
    if (component instanceof OAuthSelectorComponent || component instanceof LoginDialogComponent) {
        return "login";
    }
    if (component instanceof ModelSelectorComponent) {
        return "models";
    }
    if (component instanceof ThinkingSelectorComponent) {
        return "reasoning";
    }
    if (component instanceof SettingsSelectorComponent) {
        return "settings";
    }
    if (component instanceof SessionSelectorComponent) {
        return "sessions";
    }
    if (component instanceof TreeSelectorComponent || component instanceof UserMessageSelectorComponent) {
        return "tree";
    }
    if (component.constructor.name === "McpManagerView") {
        return "mcp";
    }
    return "other";
}

// La pantalla que abre un comando, para reconocer las que Pi muestra con un
// selector genérico, como la primera de /login.
const BY_COMMAND: Record<string, Screen> = {
    login: "login",
    logout: "login",
    model: "models",
    "scoped-models": "models",
    thinking: "reasoning",
    settings: "settings",
    resume: "sessions",
    tree: "tree",
    fork: "tree",
    mcp: "mcp",
};

// `texto` es lo enviado («/login» o «/login anthropic») o el nombre del comando.
export function commandScreen(text: string): Screen | undefined {
    const name = text.trim().replace(/^\//, "").split(/\s/)[0] ?? "";
    return BY_COMMAND[name];
}
