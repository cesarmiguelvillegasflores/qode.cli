import { matchesKey } from "@earendil-works/pi-tui";
import { HELP_SHORTCUT } from "../../shared/shortcuts.ts";

// Whether `data` is Ctrl+H. In terminals without kitty's keyboard protocol, Ctrl+H and
// Backspace send the same byte (0x08), and in Windows Terminal that is Ctrl+Backspace: that
// byte only counts as Ctrl+H with the text field empty, where Backspace would do nothing, and
// outside Windows Terminal.
export function isHelpKey(data: string, emptyField: boolean, environment: NodeJS.ProcessEnv) {
    if (!matchesKey(data, HELP_SHORTCUT)) {
        return false;
    }
    return data !== "\x08" || (emptyField && !environment.WT_SESSION);
}
