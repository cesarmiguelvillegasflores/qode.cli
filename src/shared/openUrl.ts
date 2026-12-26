import { spawn } from "node:child_process";

// Opens a web address in the user's browser, without a shell. Best effort: whoever calls it
// shows the address too.
export function openUrl(address: string) {
    if (!/^https:\/\//.test(address)) {
        return;
    }
    const [command, args] =
        process.platform === "darwin"
            ? ["open", [address]]
            : process.platform === "win32"
              ? ["rundll32", ["url.dll,FileProtocolHandler", address]]
              : ["xdg-open", [address]];
    spawn(command as string, args as string[], { stdio: "ignore", detached: true })
        .on("error", () => {})
        .unref();
}
