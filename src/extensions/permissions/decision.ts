import type { Mode } from "../../shared/mode.ts";

// What the agent wants to do, to decide whether it can.
export type Classroom =
    | "read"
    // Reading a file with secrets or passwords (.env, id_rsa…).
    | "secrets"
    | "edit"
    // Inside the project, but with secrets or able to run code (.git, .pi).
    | "editSensitive"
    // Outside the project, or where it could not be checked.
    | "editOutside"
    | "readCommand"
    | "command"
    // Names a file with secrets and is not read only.
    | "secretsCommand"
    | "dangerousCommand"
    // qode's task documents: starting a work and integrating one ask on their own, and updating
    // one only writes it.
    | "work"
    // qode's web search, which sends only the query to the search service, and reading a page,
    // whose address can carry data to any server.
    | "webSearch"
    | "webFetch"
    // From an MCP server or another extension: it is not known what it does.
    | "other";

export type Decision =
    | "allow"
    // Permission for the whole session is valid, and is offered.
    | "ask"
    | "always-ask"
    // The auto mode reviewer (reviewer.ts) lets it run or blocks it, without asking the user.
    | "review"
    | "block";

const TABLE: Record<Classroom, Record<Mode, Decision>> = {
    read: { plan: "allow", manual: "allow", auto: "allow" },
    secrets: { plan: "always-ask", manual: "always-ask", auto: "review" },
    edit: { plan: "block", manual: "ask", auto: "allow" },
    editSensitive: { plan: "block", manual: "always-ask", auto: "review" },
    editOutside: { plan: "block", manual: "always-ask", auto: "review" },
    readCommand: { plan: "allow", manual: "allow", auto: "allow" },
    command: { plan: "block", manual: "ask", auto: "review" },
    secretsCommand: { plan: "block", manual: "always-ask", auto: "review" },
    dangerousCommand: { plan: "block", manual: "always-ask", auto: "review" },
    work: { plan: "block", manual: "allow", auto: "allow" },
    webSearch: { plan: "allow", manual: "allow", auto: "allow" },
    webFetch: { plan: "always-ask", manual: "ask", auto: "review" },
    other: { plan: "always-ask", manual: "ask", auto: "review" },
};

/** Whether a permission or a rule can cover it: not what manual mode always asks. */
export const isCoverable = (classroom: Classroom) => TABLE[classroom].manual !== "always-ask";

export function decide(classroom: Classroom, mode: Mode): Decision {
    return TABLE[classroom][mode];
}
