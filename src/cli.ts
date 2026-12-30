#!/usr/bin/env node
import { EventEmitter } from "node:events";
import { main } from "@earendil-works/pi-coding-agent";
import { activity } from "./extensions/activity/index.ts";
import { shortcuts } from "./extensions/shortcuts/index.ts";
import { help } from "./extensions/help/index.ts";
import { handbook } from "./extensions/handbook/index.ts";
import { addons } from "./extensions/addons/index.ts";
import { bar } from "./extensions/topbar/index.ts";
import { browser } from "./extensions/browser/index.ts";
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
import { repository } from "./extensions/repository/index.ts";
import { clear } from "./extensions/clear/index.ts";
import { modes } from "./extensions/modes/index.ts";
import { panels } from "./extensions/panels/index.ts";
import { createPermissions } from "./extensions/permissions/index.ts";
import { questions } from "./extensions/questions/index.ts";
import { processes } from "./extensions/processes/index.ts";
import { profiles } from "./extensions/profiles/index.ts";
import { reasoning } from "./extensions/reasoning/index.ts";
import { sessions } from "./extensions/sessions/index.ts";
import { history } from "./extensions/history/index.ts";
import { sounds } from "./extensions/sounds/index.ts";
import { voice } from "./extensions/voice/index.ts";
import { web } from "./extensions/web/index.ts";
import { subagents } from "./extensions/subagents/index.ts";
import { tasks } from "./extensions/tasks/index.ts";
import { argumentsWithThemes, themes } from "./extensions/themes/index.ts";
import pkg from "../package.json" with { type: "json" };

const args = process.argv.slice(2);

// Each extension listens to what the others emit (nearly all, to the language one), and past
// ten listeners Node writes a leak warning over the interface.
EventEmitter.defaultMaxListeners = 50;

// Subagents have the permissions of the session.
const permissions = createPermissions();

// Pi announces its new version on startup and suggests `pi update`, but the one qode uses is
// its own dependency: it is updated with qode.
process.env["PI_SKIP_VERSION_CHECK"] = "1";

if (args[0] === "-v" || args[0] === "--version") {
    console.log(`${pkg.name} - ${pkg.version}`);
} else {
    await main(argumentsWithThemes(args), {
        extensionFactories: [
            // The first one: it sets the language the others register with.
            language,
            // Before the permissions: while the conversation moves to a worktree it blocks
            // every call, and the user must not be asked about one first.
            workflow,
            permissions.extension,
            search,
            questions,
            themes,
            panels,
            // After the panels, because it draws outside what they do with the editor's place,
            // and before those that read keys: on the cover it must see them first.
            chat,
            activity,
            start(pkg.version),
            bar,
            sidebar,
            reasoning,
            modes,
            tasks,
            subagents(permissions.forSubagent),
            profiles,
            processes,
            web,
            changes,
            lazygit,
            repository,
            sessions,
            history,
            sounds,
            voice,
            handbook,
            addons,
            browser,
            editor,
            images,
            welcome,
            // Before the command menu, which also runs /hotkeys: it must see the key that opens
            // it.
            shortcuts,
            commands,
            help,
            clear,
            // The last one: it writes to the terminal once the others have let go of it.
            farewell,
        ],
    });
}
