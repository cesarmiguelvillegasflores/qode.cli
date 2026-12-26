import { basename } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRelease, isKeyRepeat, matchesKey, parseKey } from "@earendil-works/pi-tui";
import type { Component, OverlayOptions, TUI, TuiMouseEvent } from "@earendil-works/pi-tui";
import { SAVED_EVENT, SHOW_CHANGES_EVENT } from "../../shared/files.ts";
import type { ShowChangesNotice } from "../../shared/files.ts";
import { CHANGES_PANEL_KEY } from "../../shared/shortcuts.ts";
import { readChanges } from "../../shared/changes.ts";
import { editedByAi } from "../../shared/edits.ts";
import { abbreviateFolder } from "../../shared/folder.ts";
import { wrapMethod } from "../../shared/wrap.ts";
import { LAZYGIT_EVENT, REPOSITORY_EVENT, readBranch } from "../../shared/git.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { realModel } from "../../shared/model.ts";
import { currentMode } from "../../shared/mode.ts";
import { PROCESSES_EVENT, SHOW_PROCESSES_EVENT } from "../../shared/processes.ts";
import type { ProcessesNotice, ShowProcessesNotice, ProcessInfo } from "../../shared/processes.ts";
import { SHOW_SESSIONS_EVENT, firstMessageOf, sessionTitle } from "../../shared/session.ts";
import { TASKS_EVENT } from "../../shared/tasks.ts";
import type { TasksNotice, Task } from "../../shared/tasks.ts";
import { findContainer, focusedComponent, isEditor, getTui } from "../../shared/tui.ts";
import { CHAT_EVENT, ZONES_EVENT, zonesKey } from "../../shared/zones.ts";
import type { ChatNotice, ZonesNotice, Zone } from "../../shared/zones.ts";
import { WIDTH } from "./box.ts";
import { VIEW_CHANGES, changeList, collect } from "./changes.ts";
import type { SeenFile } from "./changes.ts";
import { MIN_COLUMNS, MIN_ROWS, widthBeside, drawColumn, hasRoom } from "./column.ts";
import type { Action, Column, Content } from "./column.ts";
import type { Status } from "./status.ts";
import type { Integration } from "./integration.ts";
import { move, isCurrent } from "./list.ts";
import { statusOf, readServers } from "./mcp.ts";
import { readPlugins } from "./plugins.ts";
import { texts } from "./texts.ts";

// Por si algo cambia desde fuera: el usuario edita, confirma o toca /mcp.
const EVERY = 15_000;
// Un servidor MCP que se está conectando se mira más a menudo.
const EVERY_CONNECTION = 1000;
// Lo que se espera, al abrir, a los servidores que no dicen que se están
// conectando: los que declaran sus herramientas al modelo (`direct`).
const STARTUP = 30_000;

// La barra superior ocupa la primera fila, y otra libre los separa.
const ROW = 2;
// La columna libre entre la conversación y los paneles va en el overlay: si no,
// Pi alarga sobre ella el fondo de los mensajes, solo en las filas del overlay.
const MARGIN = 1;

// Una columna a la derecha, de la barra superior al final de la pantalla, con los
// paneles: STATS (proyecto, modelo, modo, sesión e integraciones), los cambios
// y, si hay, los procesos en segundo plano y los todos. Pi no tiene columnas: todo lo suyo, también el
// chat, se dibuja más estrecho y los paneles son un overlay en el hueco.
export function sidebar(pi: ExtensionAPI) {
    let isOpen = false;
    let tasks: readonly Task[] = [];
    let processes: readonly ProcessInfo[] = [];
    let redraw = () => {};
    let undo = () => {};

    // Con el teclado en la lista de cambios, el archivo en el que está.
    let focusTarget: Content["focus"];

    pi.events.on(CHAT_EVENT, (data) => {
        // En la portada solo están la barra y la tarjeta. Sale a la vez que el
        // chat, para que este ya aparezca con su ancho.
        isOpen = (data as ChatNotice).status !== "cover";
        redraw();
    });
    pi.events.on(TASKS_EVENT, (data) => {
        tasks = (data as TasksNotice).tasks;
        redraw();
    });
    pi.events.on(PROCESSES_EVENT, (data) => {
        processes = (data as ProcessesNotice).processes;
        redraw();
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = getTui(ctx);
        redraw = () => tui.requestRender();
        const reader = readData(ctx);
        const fits = () => hasRoom(tui.terminal.columns, tui.terminal.rows);
        const isSeen = () => isOpen && fits();
        const content = (): Content => ({
            status: reader.read(),
            tasks,
            processes,
            files: reader.files(),
            focus: focusTarget,
        });

        const narrowDown = (total: number) => (isSeen() ? widthBeside(total, tui.terminal.columns) : total);
        // Todo lo que dibuja Pi: la conversación, lo que hace el agente, el chat
        // (o la pregunta que haya en su sitio) y el pie. Por fuera de las capas
        // de `chat`, que así ya recibe el ancho que queda.
        const layers = tui.children.flatMap((part) => [
            wrapMethod(part, "render", (draw) => (total) => draw(narrowDown(total))),
            wrapMethod(part, "handleMouse", (handleEvent) => (event: TuiMouseEvent) => {
                const width = narrowDown(event.width);
                return event.x < width ? handleEvent({ ...event, width }) : undefined;
            }),
        ]);
        const theEditor = () => findContainer(tui)?.children.find(isEditor);
        const inChat = () => isEditor(focusedComponent(tui));

        const release = () => {
            if (focusTarget) {
                focusTarget = undefined;
                column.release(theEditor() ?? null);
            }
        };
        // El atajo o el comando de los cambios: toma el teclado, y otra vez lo suelta.
        toggleChanges = () => {
            if (!fits()) {
                ctx.ui.notify(texts().doesNotFit(MIN_COLUMNS, MIN_ROWS), "info");
            } else if (focusTarget) {
                release();
            } else {
                focusTarget = { option: undefined };
                column.take();
                redraw();
            }
        };
        const make = (action: Action) => {
            release();
            if (action.kind === "sessions") {
                pi.events.emit(SHOW_SESSIONS_EVENT, undefined);
            } else if (action.kind === "lazygit") {
                pi.events.emit(LAZYGIT_EVENT, undefined);
            } else if (action.kind === "processes") {
                const { kind: _type, ...notice } = action;
                pi.events.emit(SHOW_PROCESSES_EVENT, notice satisfies ShowProcessesNotice);
            } else {
                const notice: ShowChangesNotice = action.option === VIEW_CHANGES ? {} : { path: action.option };
                pi.events.emit(SHOW_CHANGES_EVENT, notice);
            }
        };
        const column = put(tui, ctx, { isSeen, content, onPress: make });

        // Con el teclado en los cambios. Lo que no es suyo vuelve al chat, para que
        // escribir o abrir un menú no exija salir antes.
        const inList = (data: string, { option }: NonNullable<typeof focusTarget>) => {
            const list = changeList(reader.files(), ctx.ui.theme);
            const keys = getKeybindings();
            if (!isSeen()) {
                release();
                return undefined;
            }
            const chosen = isCurrent(list, option);
            const go = (steps: number) => {
                focusTarget = { option: move(list, chosen, steps) };
                redraw();
            };
            if (keys.matches(data, "tui.select.cancel")) {
                release();
            } else if (keys.matches(data, "tui.select.up")) {
                go(-1);
            } else if (keys.matches(data, "tui.select.down")) {
                go(1);
            } else if (matchesKey(data, "home")) {
                go(-Infinity);
            } else if (matchesKey(data, "end")) {
                go(Infinity);
            } else if (keys.matches(data, "tui.select.confirm")) {
                if (chosen !== undefined && !isKeyRepeat(data)) {
                    make({ kind: "change", option: chosen });
                }
            } else {
                if (parseKey(data) !== undefined || data.startsWith("\x1b[200~")) {
                    release();
                }
                return undefined;
            }
            return { consume: true };
        };
        // Pi quita este oyente con la sesión.
        ctx.ui.onTerminalInput((data) => {
            if (isKeyRelease(data)) {
                return undefined;
            }
            // Una pregunta de permiso, por ejemplo, se queda con el teclado.
            if (focusTarget && !column.focusedOne()) {
                focusTarget = undefined;
            }
            // En los menús las teclas son suyas. En la portada, `chat` lo abre
            // antes con cualquier tecla.
            if (!isOpen || (!focusTarget && !inChat())) {
                return undefined;
            }
            if (!matchesKey(data, CHANGES_PANEL_KEY)) {
                return focusTarget && inList(data, focusTarget);
            }
            if (!isKeyRepeat(data)) {
                toggleChanges();
            }
            return { consume: true };
        });
        undo = () => {
            layers.forEach((remove) => remove());
            focusTarget = undefined;
            column.remove();
            reader.stop();
        };
    });

    pi.on("session_shutdown", () => {
        undo();
        undo = () => {};
        redraw = () => {};
        toggleChanges = () => {};
    });

    let toggleChanges = () => {};
    function register() {
        pi.registerCommand("qode:changes-panel", {
            description: texts().chooseChange,
            handler: async () => toggleChanges(),
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);

    function put(
        tui: TUI,
        ctx: ExtensionContext,
        { isSeen, content, onPress }: {
            isSeen: () => boolean;
            content: () => Content;
            onPress: (action: Action) => void;
        },
    ) {
        let column: Column = { lines: [], zones: [], buttons: [] };
        let announcedZones = "";

        const announceZones = (zones: Zone[]) => {
            const settingKey = zonesKey(zones);
            if (settingKey !== announcedZones) {
                announcedZones = settingKey;
                pi.events.emit(ZONES_EVENT, { origin: "sidebar", zones } satisfies ZonesNotice);
            }
        };
        const options: OverlayOptions = {
            anchor: "top-right",
            width: MARGIN + WIDTH,
            margin: { top: ROW, right: 1 },
            nonCapturing: true,
            visible: () => {
                const visible = isSeen();
                if (!visible) {
                    announceZones([]);
                }
                return visible;
            },
        };
        const overlay = tui.showOverlay(
            {
                render() {
                    const { columns, rows } = tui.terminal;
                    const { theme } = ctx.ui;
                    // Con un menú delante, el editor sigue en el contenedor.
                    const editor = findContainer(tui)?.children.find(isEditor);
                    column = drawColumn(
                        content(),
                        rows - ROW,
                        theme,
                        (text) => editor?.borderColor?.(text) ?? theme.fg("border", text),
                    );
                    const col = columns - WIDTH - 1;
                    announceZones(
                        column.zones.map((zone) => ({ ...zone, row: zone.row + ROW, col: zone.col + col })),
                    );
                    return column.lines.map((line) => " ".repeat(MARGIN) + line);
                },
                invalidate() {},
                // Lo que no atiende, como la rueda, llega a la conversación.
                handleMouse(event) {
                    const x = event.x - MARGIN;
                    const button = column.buttons.find(
                        ({ row, col, width, height }) =>
                            event.y >= row &&
                            event.y < row + height &&
                            x >= col &&
                            x < col + width,
                    );
                    if (
                        !button ||
                        event.button !== "left" ||
                        (event.type !== "press" && event.type !== "click")
                    ) {
                        return undefined;
                    }
                    if (event.type === "click") {
                        onPress(button.action);
                    }
                    return { handled: true };
                },
            },
            options,
        );
        return {
            take: () => overlay.focus(),
            release: (target: Component | null) => overlay.unfocus({ target }),
            focusedOne: () => overlay.isFocused(),
            remove: () => {
                overlay.hide();
                announceZones([]);
            },
        };
    }

    // Lee en segundo plano lo que enseña el panel. El modelo y el modo se miran
    // al dibujar: quien los cambia ya redibuja la pantalla.
    function readData(ctx: ExtensionContext) {
        const folder = abbreviateFolder(ctx.cwd);
        // La raíz no tiene nombre.
        const project = basename(ctx.cwd) || ctx.cwd;
        const execute = pi.exec.bind(pi);
        const started = Date.now();
        let isActive = true;
        let branch: string | undefined;
        let files: SeenFile[] | undefined;
        let withGit = false;
        let servers: string[] = [];
        let mcp: Integration[] = [];
        const pendingOnes = new Set<string>();
        // No cambia una vez escrito.
        let firstMessageText: string | undefined;
        let plugins: Integration[] = [];

        // Nunca dos veces a la vez: un aviso que llega durante una lectura la
        // repite al terminar.
        const oneByOne = (read: () => Promise<void>) => {
            let isReading = false;
            let repeat = false;
            return async function readOther(): Promise<void> {
                if (isReading) {
                    repeat = true;
                    return;
                }
                isReading = true;
                try {
                    await read();
                } catch {
                    // Se queda lo que se sabía.
                } finally {
                    isReading = false;
                }
                if (isActive) {
                    redraw();
                    if (repeat) {
                        repeat = false;
                        await readOther();
                    }
                }
            };
        };

        const checkGit = oneByOne(async () => {
            const [newBranch, readItems] = await Promise.all([
                readBranch(execute, ctx.cwd),
                readChanges(execute, ctx.cwd),
            ]);
            branch = newBranch;
            // Si git no responde a tiempo, se queda lo que se sabía.
            if (!readItems && withGit) {
                return;
            }
            withGit = readItems !== undefined;
            files = collect(editedByAi(ctx.sessionManager.getBranch(), ctx.cwd), readItems, ctx.cwd);
        });

        const checkConnections = () => {
            const starting = Date.now() - started < STARTUP;
            const freshItems = servers.map((name): Integration => {
                const status = statusOf(name, pi);
                if (status === "connecting") {
                    pendingOnes.add(name);
                }
                // Si estuvo pendiente y ya no lo está, falló.
                const wait = status === "down" && starting && !pendingOnes.has(name);
                return { name, status: wait ? "connecting" : status };
            });
            if (JSON.stringify(freshItems) !== JSON.stringify(mcp)) {
                mcp = freshItems;
                redraw();
            }
        };
        const checkIntegrations = oneByOne(async () => {
            const where = { piFolder: getAgentDir(), project: ctx.cwd, trusted: ctx.isProjectTrusted() };
            // Con --no-mcp no hay /mcp, y ningún servidor se conecta.
            const withMcp = pi.getCommands().some(({ name }) => name === "mcp");
            servers = withMcp ? await readServers(where, pi.getMcpServers()) : [];
            if (isActive) {
                checkConnections();
                plugins = await readPlugins(where);
            }
        });

        const checkAll = () => {
            void checkGit();
            void checkIntegrations();
        };
        checkAll();
        const clocks = [
            setInterval(checkAll, EVERY),
            setInterval(() => {
                if (mcp.some(({ status }) => status === "connecting")) {
                    checkConnections();
                }
            }, EVERY_CONNECTION),
        ];
        // Que no impidan a qode terminar.
        clocks.forEach((clock) => clock.unref());
        rereadGit = () => void checkGit();

        return {
            read: (): Status => {
                const model = realModel(ctx);
                const { sessionManager } = ctx;
                firstMessageText ??= firstMessageOf(sessionManager.getEntries());
                return {
                    project,
                    folder,
                    branch,
                    model: model?.id,
                    level: model?.reasoning ? pi.getThinkingLevel() : undefined,
                    mode: currentMode(),
                    session: sessionTitle(sessionManager.getSessionName(), firstMessageText ?? ""),
                    mcp,
                    plugins,
                };
            },
            stop: () => {
                isActive = false;
                clocks.forEach((clock) => clearInterval(clock));
                rereadGit = () => {};
            },
            files: () => files,
        };
    }

    // Momentos en que pueden haber cambiado los archivos o la rama.
    let rereadGit = () => {};
    pi.on("tool_result", () => rereadGit());
    // Al acabar el turno, Pi ya apuntó en la sesión lo que editó el agente.
    pi.on("turn_end", () => rereadGit());
    pi.on("agent_end", () => rereadGit());
    pi.events.on(SAVED_EVENT, () => rereadGit());
    pi.events.on(REPOSITORY_EVENT, () => rereadGit());
    pi.on("input", () => rereadGit());

    // Al cambiar el nombre de la sesión.
    pi.on("session_info_changed", () => redraw());
}
