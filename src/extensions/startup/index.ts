import { keyText } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { Component, TUI } from "@earendil-works/pi-tui";
import { HELP_SHORTCUT, COMMANDS_SHORTCUT } from "../../shared/shortcuts.ts";
import { abbreviateFolder } from "../../shared/folder.ts";
import { readBranch } from "../../shared/git.ts";
import { paintWith } from "../../shared/roles.ts";
import { escapeLine } from "../../shared/text.ts";
import { rowsBefore } from "../../shared/tui.ts";
import { CHAT_EVENT, ZONES_EVENT, zonesKey } from "../../shared/zones.ts";
import type { ChatNotice, ZonesNotice, ChatStatus } from "../../shared/zones.ts";
import { drawCard, cardZones } from "./card.ts";
import type { Shortcut, Datum, Data, CardStatus } from "./card.ts";
import { texts } from "./texts.ts";

// Rows taken by the top bar and, below, pi's editor (3) and footer (1): the start screen is
// centered in the rest.
const TAKEN_ROWS = 5;

// The header starts with an empty row, which the top bar covers.
const ROWS_BEFORE = 1;

// null is in the card on the cover; when the chat appears it comes out of it and, when it
// arrives beside it, "qode.cli" is left alone and centered.
const CARDS: Record<ChatStatus, CardStatus> = {
    cover: "complete",
    opening: "no-mascot",
    open: "logo-only",
};

// Except those of the command menu and the help, which are qode's, the keys come from pi's
// configuration, which the user can change.
function readShortcuts(): Shortcut[] {
    const { commands, stop, help, exit } = texts();
    return [
        { id: "commands", key: COMMANDS_SHORTCUT, action: commands },
        { id: "stop", key: keyText("app.interrupt"), action: stop },
        { id: "help", key: HELP_SHORTCUT, action: help },
        { id: "exit", key: keyText("app.exit"), action: exit },
    ].filter(({ key }) => key !== "");
}

// The summary's left column.
function readInfo(version: string, folder: string, branch: string | undefined, tools: number): Datum[] {
    const t = texts();
    return [
        { label: t.version, value: `v${version}`, highlighted: true },
        { label: t.path, value: escapeLine(folder), trimming: "start" },
        { label: t.git, value: branch === undefined ? t.noBranch : escapeLine(branch) },
        { label: t.tools, value: t.activeOnes(tools), highlighted: true },
    ];
}

export function start(version: string) {
    return (pi: ExtensionAPI) => {
        let chat: ChatStatus = "open";
        let redraw = () => {};
        pi.events.on(CHAT_EVENT, (data) => {
            chat = (data as ChatNotice).status;
            redraw();
        });

        pi.on("session_start", (_e, ctx) => {
            redraw = () => {};
            if (ctx.mode !== "tui") {
                return;
            }
            let announcedZones = "";
            const folder = abbreviateFolder(ctx.cwd);
            // Reading it once is enough: the card goes away with the first message.
            let branch: string | undefined;
            void readBranch(pi.exec.bind(pi), ctx.cwd).then((found) => {
                branch = found;
                redraw();
            });

            // Says where the mascot, the logo and each shortcut are, only when it changes. They
            // count from the start of the conversation: whoever uses them subtracts what has
            // scrolled.
            function announceZones(tui: TUI, header: Component, data: Data, width: number) {
                const rows = tui.terminal.rows;
                const before = (rowsBefore(tui, header, width) ?? 0) + ROWS_BEFORE;
                const zones = cardZones(data, width, rows - TAKEN_ROWS).map((zone) => ({
                    ...zone,
                    row: zone.row + before,
                }));
                const settingKey = zonesKey(zones);
                if (settingKey !== announcedZones) {
                    announcedZones = settingKey;
                    pi.events.emit(ZONES_EVENT, { origin: "start", zones } satisfies ZonesNotice);
                }
            }

            ctx.ui.setHeader((tui, theme) => {
                redraw = () => tui.requestRender();
                const header: Component = {
                    // The first row is under the top bar.
                    render: (width: number) => {
                        const data: Data = {
                            version,
                            info: readInfo(version, folder, branch, pi.getActiveTools().length),
                            shortcuts: readShortcuts(),
                            mascot: CARDS[chat],
                            ...(chat === "cover" && { invitation: texts().start }),
                        };
                        const rows = tui.terminal.rows;
                        announceZones(tui, header, data, width);
                        return [
                            "",
                            ...drawCard(data, width, rows - TAKEN_ROWS, (color, text) =>
                                paintWith(tui, theme, color, text),
                            ),
                        ];
                    },
                    invalidate() {},
                };
                return header;
            });
        });
    };
}
