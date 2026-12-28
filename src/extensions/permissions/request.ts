import { relative, sep } from "node:path";
import { isToolCallEventType } from "@earendil-works/pi-coding-agent";
import type { ToolCallEvent } from "@earendil-works/pi-coding-agent";
import { PLAN_TOOL } from "../../shared/mode.ts";
import { QUESTION_TOOL } from "../../shared/question.ts";
import { isReadOnly } from "../../shared/readOnly.ts";
import { runsCommands } from "../../shared/shell.ts";
import { SUBAGENT_TOOL } from "../../shared/subagents.ts";
import { TASKS_TOOL } from "../../shared/tasks.ts";
import { escapeText } from "../../shared/text.ts";
import { WEB_FETCH_TOOL, WEB_SEARCH_TOOL } from "../../shared/web.ts";
import { INTEGRATE_WORK_TOOL, REPORT_CHECK_TOOL, SIZE_TOOL, START_WORK_TOOL, UPDATE_WORK_TOOL } from "../../shared/work.ts";
import type { Classroom } from "./decision.ts";
import { OLD_PERMISSIONS_FILE, PERMISSIONS_FILE } from "./saved.ts";
import { isDangerous } from "./dangerous.ts";
import { realRoot, locate } from "./paths.ts";
import type { Location } from "./paths.ts";
import { isSensitive, namesSensitive } from "./sensitive.ts";
import { texts } from "./texts.ts";

export interface PermissionRequest {
    classroom: Classroom;
    question: string;
    detail: string;
}

type Call = Pick<ToolCallEvent, "toolName" | "input">;

// Besides reading, these change nothing: present_plan and ask_user only ask the user,
// update_todos only changes the list they see, qode_size_task only notes a request's size and
// each call of a subagent has its own permission.
const FREE = new Set(["find", "ls", PLAN_TOOL, QUESTION_TOOL, TASKS_TOOL, SIZE_TOOL, SUBAGENT_TOOL]);

const WORK = new Set([START_WORK_TOOL, UPDATE_WORK_TOOL, INTEGRATE_WORK_TOOL, REPORT_CHECK_TOOL]);

// Project folders from which code runs without going through bash: Git's hooks and pi's
// extensions.
const WITH_CODE = new Set([".git", ".pi"]);

// The written path and, if it is another one (a link), where it leads.
function describeDetail(path: string, location: Location) {
    const detail = escapeText(path);
    return location.kind === "uncertain" || location.target === path
        ? detail
        : `${detail}\n→ ${escapeText(location.target)}`;
}

function leadsToSecrets(path: string, location: Location) {
    return isSensitive(path) || (location.kind !== "uncertain" && isSensitive(location.target));
}

function requestRead(tool: "read" | "grep", path: string, project: string): PermissionRequest {
    const location = locate(path, project);
    return {
        classroom: leadsToSecrets(path, location) ? "secrets" : "read",
        question: texts().secrets(tool),
        detail: describeDetail(path, location),
    };
}

// Pi already draws write's content and edit's diff above the dialog.
function requestFile(
    tool: "write" | "edit",
    path: string,
    project: string,
): PermissionRequest {
    // If the file does not exist, edit tries other spellings of the name and could end up on
    // one different from the one checked here.
    const location = locate(path, project, {
        mustExist: tool === "edit",
    });
    const detail = describeDetail(path, location);
    const t = texts();

    switch (location.kind) {
        case "inside": {
            const name = location.target.split(sep).at(-1);
            const folders = relative(realRoot(project), location.target).toLowerCase().split(sep);
            return leadsToSecrets(path, location) || name === PERMISSIONS_FILE || name === OLD_PERMISSIONS_FILE || folders.some((c) => WITH_CODE.has(c))
                ? { classroom: "editSensitive", question: t.sensitiveEdit(tool), detail }
                : { classroom: "edit", question: t.allow(tool), detail: escapeText(path) };
        }
        case "outside":
            return { classroom: "editOutside", question: t.outside(tool), detail };
        case "uncertain":
            return { classroom: "editOutside", question: t.uncertain(tool), detail };
    }
}

function requestCommand(tool: string, command: string): PermissionRequest {
    const t = texts();
    const detail = `$ ${escapeText(command)}`;
    if (isDangerous(command)) {
        return { classroom: "dangerousCommand", question: t.dangerous, detail };
    }
    const reads = isReadOnly(command);
    if (namesSensitive(command)) {
        return { classroom: reads ? "secrets" : "secretsCommand", question: t.secrets(tool), detail };
    }
    return { classroom: reads ? "readCommand" : "command", question: t.allow(tool), detail };
}

export function createRequestInfo(e: Call, project: string): PermissionRequest {
    const event = e as ToolCallEvent;
    if (isToolCallEventType("read", event)) {
        return requestRead("read", event.input.path, project);
    }
    if (isToolCallEventType("grep", event)) {
        const { path = ".", glob = "" } = event.input;
        const permissionRequest = requestRead("grep", path, project);
        return namesSensitive(glob)
            ? { ...permissionRequest, classroom: "secrets", detail: `${escapeText(path)} (${escapeText(glob)})` }
            : permissionRequest;
    }
    if (isToolCallEventType("write", event)) {
        return requestFile("write", event.input.path, project);
    }
    if (isToolCallEventType("edit", event)) {
        return requestFile("edit", event.input.path, project);
    }
    // bash_background is the same command without waiting: it is asked like bash's.
    if (runsCommands(e.toolName)) {
        return requestCommand(e.toolName, String((e.input as { command?: unknown }).command ?? ""));
    }
    if (e.toolName === WEB_FETCH_TOOL) {
        const { url } = e.input as { url?: unknown };
        return { classroom: "webFetch", question: texts().allow(e.toolName), detail: escapeText(String(url ?? "")) };
    }
    return {
        classroom: FREE.has(e.toolName)
            ? "read"
            : e.toolName === WEB_SEARCH_TOOL
              ? "webSearch"
              : WORK.has(e.toolName)
              ? "work"
              : e.toolName === "powershell"
                ? "command"
                : "other",
        question: texts().allow(escapeText(e.toolName)),
        detail: escapeText(JSON.stringify(e.input, null, 2)),
    };
}
