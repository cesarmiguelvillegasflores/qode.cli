// The permissions extension announces through `pi.events` when it asks and when the user
// answers, so the help can explain it. Pi's events for this (`ui_prompt_start`) are no use in
// qode: pi joins overlapping questions and the top bar is a `ctx.ui.custom()` that never ends.
export const PERMISSION_EVENT = "qode:permission";

export interface PermissionNotice {
    status: "question" | "answered";
    tool: string;
}
