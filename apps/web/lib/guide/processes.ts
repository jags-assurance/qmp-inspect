/**
 * The step-by-step guide: what each process looks like, who does each step and which button comes next.
 * Pure data and rules. The page says where the record is now (<GuideMarker process step />); the strip in the app
 * shell (<WorkGuide />) turns that into "your turn" or "waiting for", and points at the button.
 */

export type GuideRole = "admin" | "engineer" | "contractor" | "client" | "tpi";

export function guideRole(session: { isJagsStaff: boolean; grants: { role: string }[] }, isAdmin: boolean): GuideRole {
  if (session.isJagsStaff) return isAdmin ? "admin" : "engineer";
  if (session.grants.some((g) => g.role === "client")) return "client";
  if (session.grants.some((g) => /contractor/.test(g.role))) return "contractor";
  return "tpi";
}

export interface GuideAction {
  /** The `data-guide` name of the button or field. */
  target: string;
  say: string;
}

export interface GuideStep {
  id: string;
  title: string;
  /** Who does it, in words. */
  who: string;
  roles: GuideRole[];
  /** What to do and what to fill in, when it is the reader's turn. */
  say: string;
  /** Buttons for this step. The first in this list that is on the page and can be pressed is highlighted. */
  actions: GuideAction[];
}

export interface GuideProcess {
  title: string;
  steps: GuideStep[];
  /** Shown when every step is done. */
  done: string;
}

const STAFF: GuideRole[] = ["admin", "engineer"];

const PROCESSES = {
  itp: {
    title: "Inspection plan (ITP)",
    done: "Everything on this plan is approved and signed.",
    steps: [
      {
        id: "write",
        title: "Add the activities",
        who: "JAGS staff",
        roles: ["admin", "engineer", "contractor"],
        say: "Add each activity with its acceptance criteria and who signs it. Submit the plan when the list is complete.",
        actions: [
          { target: "itp-add-item", say: "Start here: add an activity" },
          { target: "itp-submit", say: "Plan complete? Submit it for review" },
        ],
      },
      {
        id: "approve",
        title: "Review and approve",
        who: "The JAGS reviewer",
        roles: STAFF,
        say: "Read the activities and checklists. Tick the review box, then approve, or return it with a reason.",
        actions: [
          { target: "itp-approve", say: "Approve the plan" },
          { target: "itp-review-ack", say: "Tick this first, after reading the checklists" },
        ],
      },
      {
        id: "accept",
        title: "Client accepts the plan",
        who: "The client",
        roles: ["client"],
        say: "Read the plan, tick the review box if it shows, then accept it.",
        actions: [
          { target: "itp-accept", say: "Accept the plan" },
          { target: "itp-review-ack", say: "Tick this first, after reading the plan" },
        ],
      },
      {
        id: "notify",
        title: "Tell the parties",
        who: "JAGS staff",
        roles: STAFF,
        say: "Ask every party for its sign-off with one press. Each party is told what is waiting for it.",
        actions: [{ target: "itp-notify-all", say: "Ask all the parties" }],
      },
      {
        id: "sign",
        title: "Each party signs its own points",
        who: "The parties named on each activity",
        roles: ["admin", "engineer", "contractor", "client", "tpi"],
        say: "Open an activity that is waiting for you and press Sign off. You can only sign your own company's points.",
        actions: [
          { target: "signoff-sign", say: "Sign your point" },
          { target: "itp-activities", say: "Open an activity waiting for you" },
        ],
      },
    ],
  },
  inspection: {
    title: "Inspection",
    done: "This inspection is released. Nothing more to do here.",
    steps: [
      {
        id: "confirm",
        title: "Confirm the AI checklist",
        who: "JAGS staff",
        roles: STAFF,
        say: "Read each question. If they are right, confirm the checklist so the inspection can start.",
        actions: [{ target: "checklist-confirm", say: "Questions right? Confirm them" }],
      },
      {
        id: "start",
        title: "Choose the location and start",
        who: "The Field Engineer or the contractor doing the work",
        roles: ["admin", "engineer", "contractor"],
        say: "Use your live location or pick a project location, then press Start inspection.",
        actions: [
          { target: "inspection-start", say: "Start the inspection" },
          { target: "inspection-location", say: "First, choose where you are" },
        ],
      },
      {
        id: "answer",
        title: "Answer every item and add evidence",
        who: "The person inspecting",
        roles: ["admin", "engineer", "contractor"],
        say: "Answer Yes, No or N/A on every item. A No needs a comment. Add at least one photo or document.",
        actions: [
          { target: "inspection-answer", say: "Answer this item next" },
          { target: "inspection-next-item", say: "Go to the next unanswered item" },
          { target: "inspection-photo", say: "Add a photo or document" },
        ],
      },
      {
        id: "sign",
        title: "Sign and complete",
        who: "The person inspecting",
        roles: ["admin", "engineer", "contractor"],
        say: "Draw your signature and press Complete inspection. The record is locked after that.",
        actions: [
          { target: "inspection-complete", say: "Complete and lock the inspection" },
          { target: "inspection-signature", say: "Draw your signature here" },
        ],
      },
      {
        id: "fix",
        title: "Fix the failure and inspect again",
        who: "The responsible contractor, then the Field Engineer",
        roles: ["admin", "engineer", "contractor"],
        say: "This inspection did not pass. Raise or work the NCR, close it, then run the checklist again as the next attempt.",
        actions: [{ target: "inspection-raise-ncr", say: "Raise an NCR for the failure" }],
      },
      {
        id: "irn",
        title: "Issue the release note (IRN)",
        who: "JAGS staff or the assigned party",
        roles: ["admin", "engineer", "contractor"],
        say: "The inspection passed. Issue the release note so the next work can go on. A second person can review the inspection first.",
        actions: [{ target: "irn-issue", say: "Release the work" }],
      },
    ],
  },
  ncr: {
    title: "Non-conformance (NCR)",
    done: "This NCR is closed. Nothing more to do here.",
    steps: [
      {
        id: "assign",
        title: "Assign it and start",
        who: "JAGS staff or the person who raised it",
        roles: ["admin", "engineer", "contractor"],
        say: "Choose who fixes it and by when, then save.",
        actions: [
          { target: "ncr-assign", say: "Choose who fixes it" },
          { target: "ncr-next", say: "Start the work" },
        ],
      },
      {
        id: "action",
        title: "Write the cause and the fix",
        who: "The person assigned",
        roles: ["admin", "engineer", "contractor"],
        say: "Fill in root cause, corrective action and preventive action, then press Save progress.",
        actions: [{ target: "ncr-cause", say: "Fill in these three boxes, then save" }],
      },
      {
        id: "evidence",
        title: "Attach evidence of the fix",
        who: "The person assigned",
        roles: ["admin", "engineer", "contractor"],
        say: "Add at least one photo or linked document that shows the fix.",
        actions: [{ target: "ncr-photo", say: "Add a photo of the fix" }],
      },
      {
        id: "send",
        title: "Send for verification",
        who: "The person assigned",
        roles: ["admin", "engineer", "contractor"],
        say: "Everything needed is saved. Send it to JAGS to check.",
        actions: [{ target: "ncr-next", say: "Send it to JAGS to check" }],
      },
      {
        id: "verify",
        title: "Verify and close",
        who: "A JAGS verifier",
        roles: STAFF,
        say: "Check the fix and the evidence. Fill in the verification box, then close it, or return it for rework.",
        actions: [
          { target: "ncr-close", say: "Fix confirmed? Close the NCR" },
          { target: "ncr-verification", say: "Write what you checked" },
        ],
      },
    ],
  },
  punch: {
    title: "Punch items",
    done: "No open punch items. The punch list no longer holds up the Data Book.",
    steps: [
      {
        id: "resolve",
        title: "Fix the item and mark it resolved",
        who: "The responsible party",
        roles: ["admin", "engineer", "contractor"],
        say: "Open the item, write what was done, add a photo of the fix and resolve it.",
        actions: [
          { target: "punch-resolve", say: "Say what was fixed, then resolve" },
          { target: "punch-open", say: "Open this item" },
        ],
      },
      {
        id: "verify",
        title: "Check the fix and close it",
        who: "A JAGS Admin or a person allowed to close punch items",
        roles: STAFF,
        say: "Open an item that needs verification, check the evidence and close it, or send it back.",
        actions: [
          { target: "punch-close", say: "Fix confirmed? Close the item" },
          { target: "punch-verify", say: "Open this item to check it" },
        ],
      },
    ],
  },
  databook: {
    title: "Data Book",
    done: "The Data Book is handed over and the client has confirmed it.",
    steps: [
      {
        id: "create",
        title: "Create the book",
        who: "JAGS staff",
        roles: STAFF,
        say: "Create the Data Book. It starts as a draft, so it is safe to do early.",
        actions: [{ target: "databook-create", say: "Create the Data Book" }],
      },
      {
        id: "clear",
        title: "Clear the open checks",
        who: "JAGS staff",
        roles: STAFF,
        say: "Each red line says what is missing. Use its Fix button, then come back here.",
        actions: [{ target: "databook-fix", say: "Fix this first" }],
      },
      {
        id: "compile",
        title: "Compile the final book",
        who: "JAGS staff",
        roles: STAFF,
        say: "All checks pass. Compile the book: this locks it for issue.",
        actions: [{ target: "databook-compile", say: "Compile the book" }],
      },
      {
        id: "issue",
        title: "Print it and issue the handover",
        who: "JAGS staff",
        roles: STAFF,
        say: "Generate the PDF again now that the book is compiled, download it, then upload that copy here. A copy printed earlier is a draft and is refused.",
        actions: [{ target: "databook-issue", say: "Choose the PDF you printed after compiling" }],
      },
      {
        id: "acknowledge",
        title: "Client confirms the handover",
        who: "The client",
        roles: ["client"],
        say: "Download the package, check it, then acknowledge receipt or reject it with a reason.",
        actions: [
          { target: "handover-confirm", say: "Confirm you received it" },
          { target: "handover-acknowledge", say: "Acknowledge the handover" },
          { target: "databook-handover", say: "Open the handover certificate" },
        ],
      },
    ],
  },
  vault: {
    title: "Document",
    done: "This document is approved.",
    steps: [
      {
        id: "upload",
        title: "Add the document",
        who: "Anyone who may add documents to this folder",
        roles: ["admin", "engineer", "contractor", "client", "tpi"],
        say: "Choose the file and press Upload. Nothing else is required.",
        actions: [
          { target: "vault-upload", say: "Upload the chosen file" },
          { target: "vault-choose", say: "First, choose the file" },
        ],
      },
      {
        id: "approve",
        title: "Someone else approves it",
        who: "A JAGS reviewer or a named approver, not the person who uploaded it",
        roles: STAFF,
        say: "Open the document, check it, then approve it with a short comment.",
        actions: [{ target: "vault-approve", say: "Approve after checking it" }],
      },
    ],
  },
} satisfies Record<string, GuideProcess>;

export type GuideProcessKey = keyof typeof PROCESSES;

export function getGuideProcess(key: string): GuideProcess | null {
  return Object.hasOwn(PROCESSES, key) ? PROCESSES[key as GuideProcessKey] : null;
}

export type GuideStepState = "done" | "now" | "later";
export interface GuideView {
  title: string;
  /** Null when every step is done. */
  current: (GuideStep & { yours: boolean }) | null;
  index: number;
  steps: { id: string; title: string; who: string; state: GuideStepState }[];
  done: string;
}

/** Null for an unknown process or step. `step` "done" means finished; `skip` hides steps that do not apply. */
export function guideView(processKey: string, stepId: string, role: GuideRole, skip: string[] = []): GuideView | null {
  const process = getGuideProcess(processKey);
  if (!process) return null;
  const steps = process.steps.filter((s) => !skip.includes(s.id));
  const index = stepId === "done" ? steps.length : steps.findIndex((s) => s.id === stepId);
  if (index < 0) return null;
  const step = steps[index];
  return {
    title: process.title,
    current: step ? { ...step, yours: step.roles.includes(role) } : null,
    index,
    steps: steps.map((s, i) => ({ id: s.id, title: s.title, who: s.who, state: i < index ? "done" : i === index ? "now" : "later" })),
    done: process.done,
  };
}

// ---- Where is this record now? One small rule per process, so the pages stay simple. ----------------------

export function itpGuideStep(i: { status: string; canAccept: boolean; toNotify: boolean; signoffsOpen: boolean }): string | null {
  if (i.status === "draft") return "write";
  if (i.status === "under_review") return "approve";
  if (i.status !== "approved" && i.status !== "client_accepted") return null;
  // Client acceptance does not hold up the rest, so only the person who can accept is sent there first.
  if (i.canAccept) return "accept";
  if (i.toNotify) return "notify";
  if (i.signoffsOpen) return "sign";
  return i.status === "approved" ? "accept" : "done";
}

/** Acceptance is still open but later steps are running: leave it out rather than tick it as done. */
export const itpGuideSkip = (status: string, step: string | null) => (status === "approved" && step !== "accept" ? ["accept"] : []);

export function checklistGuideStep(i: { needsConfirm: boolean; draft: boolean; allAnswered: boolean; hasEvidence: boolean }): string {
  if (i.needsConfirm) return "confirm";
  if (!i.draft) return "start";
  return i.allAnswered && i.hasEvidence ? "sign" : "answer";
}

export function inspectionGuideStep(i: { result: string | null; released: boolean }): string {
  if (!i.result) return "answer";
  if (i.released) return "done";
  return i.result === "fail" ? "fix" : "irn";
}

export function ncrGuideStep(i: { status: string; assigned: boolean; actionSaved: boolean; evidence: number }): string {
  if (i.status === "closed") return "done";
  if (i.status === "pending_verification") return "verify";
  if (!i.assigned || i.status === "open") return "assign";
  if (!i.actionSaved) return "action";
  return i.evidence > 0 ? "send" : "evidence";
}

export function punchGuideStep(i: { open: number; resolved: number }, role: GuideRole): string {
  // Staff check fixes first: somebody is waiting for them.
  if (i.resolved > 0 && (STAFF.includes(role) || i.open === 0)) return "verify";
  return i.open > 0 ? "resolve" : "done";
}

export function databookGuideStep(i: { status: string | null; gatesPass: boolean; acknowledged: boolean }): string {
  if (!i.status) return "create";
  if (i.status === "draft") return i.gatesPass ? "compile" : "clear";
  if (i.status === "compiled") return "issue";
  return i.acknowledged ? "done" : "acknowledge";
}
