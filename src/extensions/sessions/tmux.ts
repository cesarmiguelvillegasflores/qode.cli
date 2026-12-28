import type { LiveSession } from "../../shared/live.ts";

// Going to another qode, or opening one, when they run inside tmux. Without it each terminal is
// on its own and the user can only be told where to go.

export type Tmux = NonNullable<LiveSession["tmux"]>;

export function tmuxOf(environment: NodeJS.ProcessEnv): Tmux | undefined {
    const socket = environment["TMUX"]?.split(",")[0];
    const pane = environment["TMUX_PANE"];
    return socket && pane ? { socket, pane } : undefined;
}

/** What makes tmux show the other one, if both are panes of the same server. */
export function jumpArguments(own: Tmux | undefined, target: Tmux | undefined) {
    return own && target && own.socket === target.socket ? ["-S", own.socket, "switch-client", "-t", target.pane] : undefined;
}

/**
 * What opens another qode, this same installation of it, in a window of its own. A window has the
 * environment of the tmux server, not this one's: what says where pi's folder is goes with it.
 */
export function windowArguments(own: Tmux, folder: string, command: readonly string[], environment: NodeJS.ProcessEnv) {
    const agentDir = environment["PI_CODING_AGENT_DIR"];
    const passed = agentDir ? ["-e", `PI_CODING_AGENT_DIR=${agentDir}`] : [];
    return ["-S", own.socket, "new-window", "-c", folder, ...passed, ...command];
}
