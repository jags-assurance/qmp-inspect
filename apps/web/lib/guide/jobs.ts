/**
 * Every process in the order a project needs it, for the guide's "What do you want to do?" list. The steps come from
 * processes.ts and pages.ts, the same lists the labels on the pages use.
 */

import type { JourneyStep } from "@/lib/journey/steps";
import { PAGE_GUIDES, pageHref } from "./pages";
import { getGuideProcess, type GuideAction, type GuideProcessKey, type GuideRole } from "./processes";

export interface JobStep {
  id: string;
  title: string;
  who: string;
  roles: GuideRole[];
  say: string;
  actions: GuideAction[];
  href?: string;
}

export const JOB_PHASES = [
  "Set up the client",
  "Set up the project",
  "Plan the work",
  "Do the work",
  "Fix the problems",
  "Finish and hand over",
  "Any time",
] as const;

export interface GuideJob {
  key: string;
  phase: (typeof JOB_PHASES)[number];
  /** The process, in everyday words. */
  name: string;
  why: string;
  /** What to have ready before starting. */
  need: string;
  /** Where it starts. */
  href: string;
  open: string;
  steps: JobStep[];
  done: string;
  /** Steps of the Workflow page (lib/journey/steps.ts) that tell if this is finished. */
  journey: string[];
}

const EVERYONE: GuideRole[] = ["admin", "engineer", "contractor", "client", "tpi"];
const STAFF: GuideRole[] = ["admin", "engineer"];
const DOERS: GuideRole[] = ["admin", "engineer", "contractor"];

const press = (target: string, label?: string): GuideAction => ({ do: "press", target, label });
const fill = (target: string, label: string): GuideAction => ({ do: "fill", target, label });
const choose = (target: string, label: string): GuideAction => ({ do: "choose", target, label });

/** The steps of a tracked process, without the ones that are a process of their own here. */
const steps = (key: GuideProcessKey, leaveOut: string[] = []): JobStep[] => getGuideProcess(key)!.steps.filter((s) => !leaveOut.includes(s.id));

const step = (id: string, title: string, who: string, roles: GuideRole[], say: string, actions: GuideAction[], href?: string): JobStep => ({ id, title, who, roles, say, actions, href });

/** A step that is one page of its own. */
function page(id: string, who: string, roles: GuideRole[], title?: string): JobStep {
  const g = PAGE_GUIDES.find((x) => x.id === id)!;
  return step(g.id, title ?? g.title, who, roles, g.say, g.actions, pageHref(g) ?? undefined);
}

export const GUIDE_JOBS: GuideJob[] = [
  // ---- Set up the client
  {
    key: "client",
    phase: "Set up the client",
    name: "Add a new client",
    why: "The client company comes first. Projects, people and record numbers all belong to it.",
    need: "The company name, and how JAGS works with them.",
    href: "/inspect/settings?section=clients",
    open: "Client Organisations",
    steps: [
      page("settings-clients", "JAGS Admin", ["admin"]),
      page("settings-module-licensing", "JAGS Admin", ["admin"], "Choose the features they may use"),
      page("settings-plans", "JAGS Admin", ["admin"], "Set how many people they may add"),
    ],
    done: "The client is in the list and has its features and seats.",
    journey: ["org"],
  },
  {
    key: "identity",
    phase: "Set up the client",
    name: "Set the record numbers, logo and rules",
    why: "Do this before the first record. Numbers already given do not change later.",
    need: "The client code, your company code and the logo file.",
    href: "/inspect/settings?section=numbering",
    open: "Numbering",
    steps: [
      page("settings-numbering", "JAGS Admin", ["admin"], "Set the record numbers"),
      page("settings-branding", "JAGS Admin", ["admin"], "Add the logo and colours"),
      page("settings-intervention-levels", "JAGS Admin, only if the client needs other levels", ["admin"], "Check the sign-off levels"),
      page("settings-terminology", "JAGS Admin, only if the client uses other words", ["admin"], "Change the words"),
      page("settings-automation", "JAGS Admin", ["admin"], "Switch the reminders on"),
    ],
    done: "A new record gets the right number, and reports show the right logo.",
    journey: ["rules"],
  },
  {
    key: "people",
    phase: "Set up the client",
    name: "Give your own staff access",
    why: "A new account sees nothing until it has access to a client or a project.",
    need: "Each person's name, work email and job.",
    href: "/inspect/settings?section=staff-access",
    open: "Staff Access",
    steps: [
      page("settings-staff-access", "JAGS Admin", ["admin"], "Create the account"),
      step("grant", "Choose what the person can see", "JAGS Admin", ["admin"], "On the same page, add a grant. One project is the safest choice; one organisation gives every project of that client.", [
        choose("name:staff_user_id", "The person"),
        choose("name:scope_type", "One project, one organisation or all"),
        fill("name:role", "Their role"),
        press("text:+ Add grant"),
      ], "/inspect/settings?section=staff-access"),
      page("settings-teams", "JAGS Admin, only if you use teams", ["admin"], "Put them in a team"),
      page("settings-roles", "JAGS Admin, only for special permissions", ["admin"], "Make a custom role"),
    ],
    done: "The person can log in and sees the right projects.",
    journey: ["people"],
  },

  // ---- Set up the project
  {
    key: "newproject",
    phase: "Set up the project",
    name: "Create the project",
    why: "Each job for a client is one project.",
    need: "The project number, name, place and dates.",
    href: "/inspect/projects/new",
    open: "New project",
    steps: [
      ...steps("newproject"),
      step("details", "Check the details and name one contact", "JAGS Admin", ["admin"], "Open the project. Add the site, dates and time zone, then choose the responsible person.", [
        press("text:Edit project details"),
        choose("name:responsible_person_id", "The first contact"),
      ], "/inspect/projects"),
    ],
    done: "The project is in the list with its dates and a responsible person.",
    journey: ["project"],
  },
  {
    key: "companies",
    phase: "Set up the project",
    name: "Add the companies and their logins",
    why: "Each company signs only its own points, so all must be added before the plan is written.",
    need: "For each company: what it does, a contact person and their email.",
    href: "/inspect/projects",
    open: "Projects",
    steps: [
      step("add", "Add each company", "JAGS Admin", ["admin"], "Open the project, then Parties. Add the client, the main contractor, each subcontractor and the TPI or lab, one at a time.", [
        choose("name:party_type", "What the company does"),
        fill("name:name", "Company name"),
        fill("name:contact_name", "Contact person"),
        fill("name:contact_email", "Their email, used to log in"),
        press("text:+ Add party"),
      ]),
      step("login", "Check that each one can log in", "JAGS Admin", ["admin"], "Each line must say Access active. If it says No login yet, give the login there, type the email and confirm.", []),
      step("members", "Add more people to a company", "JAGS Admin", ["admin"], "Only when more than one person of that company needs a login.", [press("text:Members")]),
    ],
    done: "Every company is on the project and says Access active.",
    journey: ["parties"],
  },
  {
    key: "projectrules",
    phase: "Set up the project",
    name: "Set the project's rules",
    why: "Decides who may write plans, where inspections happen and how early people are told.",
    need: "The contract rules on holds, notice time and who inspects.",
    href: "/inspect/projects",
    open: "Projects",
    steps: [
      step("rules", "Who may write plans and fill in checklists", "JAGS Admin", ["admin"], "Open the project. Switch on what the client and the contractor may do. Choose reviewers only if a plan needs more than one.", [
        press("text:Review & ITP rules"),
        press("text:Save review chain", "Only if you chose reviewers"),
      ]),
      step("places", "Add the places on site", "JAGS Admin", ["admin"], "Add each block or area. The inspector picks one when an inspection starts. Here you also choose if an open Hold stops the work.", [
        press("text:Inspection settings"),
        fill("name:name", "The block or area"),
        press("text:+ Add location"),
      ]),
      step("notice", "Set the notice time", "JAGS Admin", ["admin"], "How many hours before a Hold or Witness point a party is told. Leave it blank to use the client's normal time.", [
        press("text:Notice periods"),
        fill("name:hours", "Hours"),
        press("text:Save"),
      ]),
    ],
    done: "The places are listed and the rules match the contract.",
    journey: [],
  },
  {
    key: "vault",
    phase: "Set up the project",
    name: "Add and approve the documents",
    why: "The drawings and specifications that the work is checked against.",
    need: "The files, with their number and revision.",
    href: "/inspect/vault",
    open: "Document Vault",
    steps: [
      page("vault", "Anyone on the project", EVERYONE, "Open the right folder"),
      ...steps("vault"),
    ],
    done: "The documents are in the vault and approved.",
    journey: ["vault"],
  },
  {
    key: "registers",
    phase: "Set up the project",
    name: "Record instruments, welders and materials",
    why: "The Data Book checks that their certificates are in date.",
    need: "The certificates, with number and expiry date.",
    href: "/inspect/projects",
    open: "Projects, then Registers",
    steps: [page("registers", "JAGS staff or the contractor", DOERS, "Add each entry")],
    done: "Every instrument, welder and material has an entry that is in date.",
    journey: ["registers", "certs"],
  },

  // ---- Plan the work
  {
    key: "newitp",
    phase: "Plan the work",
    name: "Start an inspection plan (ITP)",
    why: "The plan says what is checked, against what, and who signs.",
    need: "The specification, or a master template that fits.",
    href: "/inspect/itps/new",
    open: "New ITP",
    steps: [
      step("way", "Choose how to start", "JAGS staff or an allowed party", ["admin", "engineer", "contractor", "client"], "A master template is fastest. AI can write a draft from your documents. Build from scratch starts empty.", [
        press("text:Start from a master template"),
        press("text:Generate from vault documents"),
        press("text:Build from scratch"),
      ], "/inspect/itps/new"),
      ...steps("newitp"),
    ],
    done: "The plan is made, as a draft.",
    journey: ["itp"],
  },
  {
    key: "itp",
    phase: "Plan the work",
    name: "Get the plan approved and signed",
    why: "No inspection starts until the plan is approved.",
    need: "Every activity, what is acceptable, and who signs it.",
    href: "/inspect/itps",
    open: "ITPs",
    steps: steps("itp"),
    done: getGuideProcess("itp")!.done,
    journey: ["itp-ready", "approve", "accept", "signoff", "signoff-mine"],
  },
  {
    key: "changeitp",
    phase: "Plan the work",
    name: "Change a plan that is already approved",
    why: "The old version is kept, and everybody sees what changed. Only when something must change.",
    need: "The reason for the change.",
    href: "/inspect/itps",
    open: "ITPs",
    steps: [
      step("small", "A small change", "JAGS staff", STAFF, "Open the plan and add or edit the activity. The app asks for a reason and makes a new revision.", [
        press("itp-first-item>itp-add-item"),
        fill("name:revision_reason", "Why it changes"),
        press("itp-first-item>itp-save-item"),
      ]),
      step("excel", "Many changes, in Excel", "JAGS staff", STAFF, "Download the plan, change it in Excel, then upload the same file. You see each change before it counts.", [
        press("text:Download for offline editing"),
        press("text:Re-upload edited file"),
        press("text:Preview changes"),
        press("text:Apply as new revision"),
      ]),
      step("again", "Approve and sign again", "JAGS staff, then each party", STAFF, "A new revision goes through the same approval and sign-offs as the first one.", [press("itp-approve")]),
    ],
    done: "The plan shows the new revision and it is approved.",
    journey: [],
  },

  // ---- Do the work
  {
    key: "inspection",
    phase: "Do the work",
    name: "Do an inspection",
    why: "The check on site, with answers, photos and a signature.",
    need: "An approved plan, the signed Hold points and your phone.",
    href: "/inspect/start-work",
    open: "Start work",
    steps: [page("start-work", "The person inspecting", DOERS, "Find the activity"), ...steps("inspection", ["fix", "irn"])],
    done: "The inspection is complete and shows Pass, Fail or Conditional.",
    journey: ["inspect", "drafts", "results"],
  },
  {
    key: "review",
    phase: "Do the work",
    name: "Check a finished inspection",
    why: "A second person looks at the answers and photos, so mistakes are found early.",
    need: "Somebody who did not do the inspection.",
    href: "/inspect/inspections",
    open: "Inspections",
    steps: [
      page("inspections", "JAGS staff", STAFF, "Open the inspection"),
      step("decide", "Approve it or reject it", "JAGS staff, not the person who inspected", STAFF, "Read every answer and photo, then decide. A rejection needs a comment.", [
        choose("name:decision", "Approve or Reject"),
        fill("name:comment", "What you found"),
        press("text:Approve inspection"),
      ]),
      step("reopen", "Correct a mistake", "JAGS staff", STAFF, "A completed inspection is locked. Re-open it with a reason, correct it, then complete it again. The first version is kept.", [press("text:Re-open inspection")]),
    ],
    done: "The inspection shows it is reviewed.",
    journey: [],
  },
  {
    key: "standalone",
    phase: "Do the work",
    name: "Do a factory test or single job",
    why: "For one test that is not part of a plan, such as a factory test. Skip it if you have none.",
    need: "What is tested, and the people who watch it.",
    href: "/inspect/standalone/new",
    open: "New standalone job",
    steps: [
      page("standalone-new", "JAGS staff, or the contractor if allowed", DOERS, "Create the job"),
      step("results", "Write each result", "The person testing", DOERS, "Add one line for each reading, and the photos.", [
        fill("name:description", "What is measured"),
        fill("name:actual_value", "The reading"),
        choose("name:result", "Pass or fail"),
        press("text:+ Add measurement"),
      ]),
      step("sign", "Let each person sign", "The tester and the witnesses", DOERS, "At least one witness signature is needed.", [
        choose("name:role", "Their role"),
        fill("name:signatory_name", "Their name"),
        press("text:+ Add signature"),
      ]),
      step("finish", "Give the result and finish", "The person testing", DOERS, "Choose the conclusion and finalise. After that the job is locked.", [
        choose("name:conclusion", "The result"),
        press("text:Finalize assignment"),
      ]),
      step("clear", "Clear a conditional pass", "A person allowed to close punch items", STAFF, "When its open items are closed, issue the clearance.", [press("text:Issue clearance")]),
    ],
    done: "The job is finalised and its report is ready.",
    journey: [],
  },

  // ---- Fix the problems
  {
    key: "newncr",
    phase: "Fix the problems",
    name: "Report a problem",
    why: "Anyone who sees something wrong writes it down here. Do it at once.",
    need: "What is wrong, where, and a photo.",
    href: "/inspect/ncrs/new",
    open: "New NCR",
    steps: steps("newncr"),
    done: "It is in the NCR or observation list with its own number.",
    journey: [],
  },
  {
    key: "ncr",
    phase: "Fix the problems",
    name: "Fix a problem and close it (NCR)",
    why: "The cause, the fix and the proof, checked by a second person.",
    need: "Who fixes it, by when, and a photo of the fix.",
    href: "/inspect/ncrs",
    open: "NCRs",
    steps: steps("ncr"),
    done: getGuideProcess("ncr")!.done,
    journey: ["problems", "ncr"],
  },
  {
    key: "reinspect",
    phase: "Fix the problems",
    name: "Inspect again after a fail",
    why: "A failed inspection stays failed. The next attempt proves the fix.",
    need: "The closed NCR or punch item.",
    href: "/inspect/inspections?result=fail",
    open: "Failed inspections",
    steps: [
      ...getGuideProcess("inspection")!.steps.filter((s) => s.id === "fix"),
      step("again", "Run the same checklist again", "The person inspecting", DOERS, "Open the checklist from Start work. The app saves it as the next attempt and keeps the first one.", [
        press("link:/inspect/checklists/#*", "Open this checklist"),
        press("inspection-start"),
      ], "/inspect/start-work"),
    ],
    done: "The newest attempt shows Pass.",
    journey: [],
  },
  {
    key: "punch",
    phase: "Fix the problems",
    name: "Walk the site and clear the punch list",
    why: "Small items left to finish. Open ones hold up the Data Book.",
    need: "The people on the walk, and a photo of each item.",
    href: "/inspect/projects",
    open: "Projects, then Punch list",
    steps: [
      step("walk", "Walk the site and write each item", "JAGS staff", STAFF, "Open the project, then Punch list. Record the walk with every item found, or add one item by itself.", [
        fill("name:walkdown_area", "The area you walked"),
        fill("name:description", "What is left to do"),
        choose("name:responsible_party_id", "Who must fix it"),
        fill("name:due_date", "By when"),
        press("text:Record walk-down"),
      ]),
      ...steps("punch"),
    ],
    done: getGuideProcess("punch")!.done,
    journey: ["problems"],
  },

  // ---- Finish and hand over
  {
    key: "release",
    phase: "Finish and hand over",
    name: "Release every passed inspection (IRN)",
    why: "The Data Book needs a release note for every inspection that passed.",
    need: "Inspections that passed and have no open NCR.",
    href: "/inspect/inspections?result=pass",
    open: "Passed inspections",
    steps: [
      ...getGuideProcess("inspection")!.steps.filter((s) => s.id === "irn").map((s) => ({ ...s, title: "Release one inspection" })),
      step("many", "Release many at once", "JAGS staff", STAFF, "In the list of inspections, tick the ones to release. Up to 50 at a time.", [
        press("text:Select all eligible on this page"),
        press("text:Issue IRN for selected"),
      ], "/inspect/inspections?result=pass"),
    ],
    done: "Every passed inspection has an IRN number.",
    journey: ["irn"],
  },
  {
    key: "databook",
    phase: "Finish and hand over",
    name: "Make the Data Book",
    why: "The final file for the client, with every record in it.",
    need: "No open NCRs or punch items, and every inspection released.",
    href: "/inspect/reports-documents",
    open: "Reports & Documents",
    steps: steps("databook", ["acknowledge"]),
    done: "The book is issued and the client is told.",
    journey: ["databook", "compile", "handover"],
  },
  {
    key: "handover",
    phase: "Finish and hand over",
    name: "Client confirms the handover",
    why: "The client's signature ends the project.",
    need: "The issued Data Book.",
    href: "/inspect/handover",
    open: "Data Book / Handover",
    steps: [
      ...getGuideProcess("databook")!.steps.filter((s) => s.id === "acknowledge"),
      step("reject", "If something is wrong", "The client", ["client"], "Reject the package and say why. JAGS corrects it and issues it again.", [press("text:Reject package")]),
      step("answer", "Answer a rejection", "JAGS staff", STAFF, "Open the handover and read the reason. Correct the records, then issue the Data Book again. Until the client confirms, there is nothing else to press.", [], "/inspect/handover"),
    ],
    done: "The certificate shows the client's name and signature.",
    journey: ["handover-view"],
  },
  {
    key: "close",
    phase: "Finish and hand over",
    name: "Close the project",
    why: "Stops the logins that are no longer needed. The records stay.",
    need: "The handover confirmed by the client.",
    href: "/inspect/projects",
    open: "Projects",
    steps: [
      step("report", "Save the last report and the history", "JAGS Admin", ["admin"], "Open the project, then Audit log, and save it as a PDF for the file.", [press("text:Export PDF")]),
      step("off", "Switch the companies' access off", "JAGS Admin", ["admin"], "Open the project, then Parties. This button works only when the project is Completed. You can switch access on again.", [press("text:Deactivate all project access")]),
    ],
    done: "The project says Completed and its companies are switched off.",
    journey: [],
  },

  // ---- Any time
  {
    key: "daily",
    phase: "Any time",
    name: "Start your day",
    why: "Shows what is waiting for you, so nothing is late.",
    need: "Two minutes.",
    href: "/inspect",
    open: "Dashboard",
    steps: [page("dashboard", "Everyone", EVERYONE, "Do the first job in the list"), page("notifications", "Everyone", EVERYONE, "Read your notifications")],
    done: "The list on your dashboard is empty.",
    journey: [],
  },
  {
    key: "offline",
    phase: "Any time",
    name: "Work where there is no signal",
    why: "You can inspect without internet, if the checklists are on your phone first.",
    need: "Signal, before you go to site.",
    href: "/inspect/start-work",
    open: "Start work",
    steps: [
      step("save", "Save the checklists first", "The person inspecting", DOERS, "Do this on the phone you take to site, while you still have signal.", [press("text:Save these checklists for offline")], "/inspect/start-work"),
      step("send", "Open the app again with signal", "The person inspecting", DOERS, "Your answers are sent by themselves. Check that the inspection shows them before you log out.", []),
    ],
    done: "The inspection shows all your answers and photos.",
    journey: [],
  },
  {
    key: "reporting",
    phase: "Any time",
    name: "Send a weekly or monthly report",
    why: "Keeps the client informed while the project runs.",
    need: "The project and the month or week.",
    href: "/inspect/settings?section=reporting",
    open: "Reporting",
    steps: [page("settings-reporting", "JAGS Admin", ["admin"], "Make the report"), page("project-reports", "Anyone on the project", EVERYONE, "Open or download it")],
    done: "The report is in the project's list of reports.",
    journey: [],
  },
  {
    key: "find",
    phase: "Any time",
    name: "Find any record or its history",
    why: "For questions from a client or an auditor.",
    need: "A number, a name or a word.",
    href: "/inspect/reports-documents",
    open: "Reports & Documents",
    steps: [
      step("search", "Search from any page", "Everyone", EVERYONE, "Press Search at the top of the screen, type a number or a word, and open the result.", []),
      page("reports-documents", "Everyone", EVERYONE, "Look by project"),
      page("settings-traceability", "JAGS Admin", ["admin"], "See the full history of one record"),
    ],
    done: "You have the record open.",
    journey: [],
  },
  {
    key: "leaver",
    phase: "Any time",
    name: "Stop access when a person leaves",
    why: "Do it the same day. Their old records and signatures stay.",
    need: "Their email address.",
    href: "/inspect/settings?section=staff-access",
    open: "Staff Access",
    steps: [
      step("stop", "Switch the account off", "JAGS Admin", ["admin"], "Go down to Offboard or restore an account, type the email and deactivate. You can switch it on again.", [
        fill("name:email", "Their email"),
        press("text:Deactivate"),
      ], "/inspect/settings?section=staff-access"),
      step("work", "Give their open work to someone else", "JAGS Admin", ["admin"], "Look for NCRs in their name and choose a new person.", [choose("name:assignee", "The person who left"), press("text:Apply", "Show their NCRs")], "/inspect/ncrs"),
    ],
    done: "The person cannot log in and has no open work.",
    journey: [],
  },
  {
    key: "login",
    phase: "Any time",
    name: "Keep your login safe",
    why: "A code from your phone stops others from using your account.",
    need: "An authenticator app on your phone.",
    href: "/inspect/account/security",
    open: "Account security",
    steps: [page("security", "Everyone", EVERYONE, "Add the second step")],
    done: "The page says two-step sign-in is on.",
    journey: [],
  },
];

export const GUIDE_ROLES: { key: GuideRole; label: string; part: string }[] = [
  { key: "admin", label: "JAGS Admin", part: "Sets up the project and the people, approves the plans, checks the fixes and hands over the Data Book." },
  { key: "engineer", label: "Field Engineer", part: "Writes the plans, does the inspections on site, reports problems and issues the release notes." },
  { key: "contractor", label: "Contractor", part: "Does the work, inspects it, signs its own points and fixes the problems it is given." },
  { key: "client", label: "Client", part: "Reads and accepts the plans, signs its own points and confirms the handover." },
  { key: "tpi", label: "TPI / Lab", part: "Checks the work independently and signs its own points." },
];

export type JobState = "done" | "next" | "todo" | "optional" | null;
/** `state` is null when the app cannot tell, or for a job done at any time. */
export type JobView = GuideJob & { state: JobState; notes: string[] };

/** The processes this role has a step in, in order, and where each one stands given the project's real progress. */
export function jobsFor(role: GuideRole, progress: Pick<JourneyStep, "key" | "state" | "optional" | "note">[] = []): JobView[] {
  let nextTaken = false;
  return GUIDE_JOBS.filter((job) => job.steps.some((s) => s.roles.includes(role))).map((job) => {
    const known = progress.filter((s) => job.journey.includes(s.key));
    const needed = known.some((s) => !s.optional) ? known.filter((s) => !s.optional) : known;
    let state: JobState = null;
    if (known.length > 0) {
      state = needed.every((s) => s.state === "done") ? "done" : needed.every((s) => s.optional) ? "optional" : "todo";
      if (!nextTaken && known.some((s) => s.state === "next")) {
        state = "next";
        nextTaken = true;
      }
    }
    return { ...job, state, notes: known.map((s) => s.note).filter((n): n is string => !!n) };
  });
}

/** The process to show first: the one asked for, else the next one to do, else the first. */
export function openingJob(jobs: JobView[], asked: unknown): JobView {
  return jobs.find((j) => j.key === asked) ?? jobs.find((j) => j.state === "next") ?? jobs[0];
}

/** Which of this role's processes a page belongs to, and the one after it. `step` is a step of a tracked process, or a page's id. */
export function jobPlace(role: GuideRole, at: { process: string; step: string } | { page: string }): { n: number; of: number; job: GuideJob; next: GuideJob | null } | null {
  const jobs = jobsFor(role);
  let i: number;
  if ("page" in at) i = jobs.findIndex((j) => j.steps.some((s) => s.id === at.page));
  else {
    const titles = getGuideProcess(at.process)?.steps ?? [];
    // Finished means the last step was the last thing done.
    const s = titles.find((x) => x.id === at.step) ?? titles.at(-1);
    i = jobs.findIndex((j) => j.key === at.process && j.steps.some((x) => x.id === s?.id));
    if (i < 0) i = jobs.findIndex((j) => j.steps.some((x) => x.say === s?.say));
  }
  return i < 0 ? null : { n: i + 1, of: jobs.length, job: jobs[i], next: jobs[i + 1] ?? null };
}
