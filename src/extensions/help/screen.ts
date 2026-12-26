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

// Which screen a pi or qode component is. Pi puts its menus in the editor's place and does not
// say which one it is: they are recognized by their class, which is internal to pi, so this
// must be checked when updating it. That of /mcp is not exported and is recognized by its name.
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

// The screen a command opens, to recognize those pi shows with a generic selector, like the
// first of /login.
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

// `text` is what was sent ("/login" or "/login anthropic") or the command's name.
export function commandScreen(text: string): Screen | undefined {
    const name = text.trim().replace(/^\//, "").split(/\s/)[0] ?? "";
    return BY_COMMAND[name];
}
