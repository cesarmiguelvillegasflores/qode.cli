import type { ExtensionFactory } from "@earendil-works/pi-coding-agent";

export const SUBAGENT_TOOL = "qode_subagent";

export interface GuardOptions {
    // The subagent can only read, in any mode.
    readOnly: boolean;
    // Tells the session the user sees that a permission is being asked or was answered.
    announce: (status: "question" | "answered", tool: string) => void;
}

// What `permissions` gives `subagents` (through cli.ts, as extensions do not import each
// other): the extension that applies to a subagent the permissions of the session.
export type Guard = (options: GuardOptions) => ExtensionFactory;
