import { SettingsManager } from "@earendil-works/pi-coding-agent";

/**
 * On closing in full screen, pi dumps the conversation to the terminal unless `resume-hint` is
 * chosen in its `fullscreenExitOutput` setting. In qode that is the default, so that only the
 * summary stays; whoever chooses `transcript` in /settings keeps the dump. It does not write to
 * settings.json.
 */
export function closeWithoutConversation() {
    SettingsManager.prototype.getFullscreenExitOutput = function (this: SettingsManager) {
        const picked =
            this.getProjectSettings().fullscreenExitOutput ??
            this.getGlobalSettings().fullscreenExitOutput;
        return picked === "transcript" ? "transcript" : "resume-hint";
    };
}
