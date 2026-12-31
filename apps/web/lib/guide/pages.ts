/**
 * The guide for every page that is not one record in a process (those use <GuideMarker>, see processes.ts): what the
 * page is for, and a numbered label for each thing to press or fill in. Matched by address, so the pages need no code.
 * Text in `text:` targets is the button's own wording; lib/guide/__tests__/pages.test.ts checks that it still exists.
 */

import type { GuideAction } from "./processes";

export const PAGE_GROUPS = ["Start here", "Projects", "Plans and inspections", "Problems", "Documents and reports", "Settings"] as const;
export type PageGroup = (typeof PAGE_GROUPS)[number];

export interface PageGuideEntry {
  id: string;
  group: PageGroup;
  /** Address after /inspect. "#" stands for one record's id. */
  path: string;
  /** The Settings section (?section=), which is also open at /inspect/organisation/<section>. */
  section?: string;
  title: string;
  say: string;
  /** A form to fill in from top to bottom: its labels turn green one by one. Otherwise the labels just explain the page. */
  form?: boolean;
  actions: GuideAction[];
}

const press = (target: string, label?: string): GuideAction => ({ do: "press", target, label });
const fill = (target: string, label: string): GuideAction => ({ do: "fill", target, label });
const choose = (target: string, label: string): GuideAction => ({ do: "choose", target, label });
const find = (label = "To find a record"): GuideAction => ({ do: "search", target: "search", label });
const setting = (section: string, title: string, say: string, actions: GuideAction[], form = false): PageGuideEntry => ({
  id: `settings-${section}`,
  group: "Settings",
  path: "/settings",
  section,
  title,
  say,
  form,
  actions,
});

export const PAGE_GUIDES: PageGuideEntry[] = [
  // ---- Start here
  {
    id: "dashboard",
    group: "Start here",
    path: "",
    title: "Your dashboard",
    say: "Start every day here. The list shows what is waiting for you. Open the first line, do it, then come back.",
    actions: [
      press("today-first", "Your most urgent job"),
      press("link:/inspect/projects/new", "Set up a new project"),
      press("link:/inspect/projects", "See your projects"),
      press("link:/inspect/itps", "See your inspection plans"),
      press("link:/inspect/inspections?result=in_progress", "Inspections not finished yet"),
      press("link:/inspect/ncrs", "Problems still open"),
    ],
  },
  {
    id: "start-work",
    group: "Start here",
    path: "/start-work",
    title: "Start work on site",
    say: "Find the activity you are about to inspect, then open its checklist. You can also scan the code on the ITP.",
    actions: [
      { do: "search", target: "name:q", label: "For the activity" },
      press("text:Scan", "Scan the code instead"),
      press("link:/inspect/checklists/#*", "Open this checklist"),
      press("text:Save these checklists for offline", "Before a site with no signal"),
    ],
  },
  {
    id: "planner",
    group: "Start here",
    path: "/planner",
    title: "Plan the work",
    say: "See who inspects what on each day. Do the late work first, or give it a new date.",
    actions: [
      choose("name:project", "Project"),
      choose("name:person", "Person"),
      press("text:Apply", "Show this work"),
      press("text:Change", "Move the date or choose the person"),
      press("text:Set date", "Give work without a date its day"),
    ],
  },
  {
    id: "journey",
    group: "Start here",
    path: "/journey",
    title: "The whole workflow",
    say: "Every stage of a project in order, with what is done and what is next. Open the first stage that is not done.",
    actions: [choose("name:org", "Client organisation"), choose("name:project", "Project"), press("text:Show", "Show this project")],
  },
  {
    id: "notifications",
    group: "Start here",
    path: "/notifications",
    title: "Notifications",
    say: "Messages sent to you. Open one and it takes you to the exact record.",
    actions: [press("link:/inspect/notifications?filter=unread", "Only the ones you have not read")],
  },
  {
    id: "security",
    group: "Start here",
    path: "/account/security",
    title: "Keep your account safe",
    say: "Add a second step to your login. You need an authenticator app on your phone.",
    actions: [press("text:Set up an authenticator app", "Start, then follow the screen")],
  },
  {
    id: "support",
    group: "Start here",
    path: "/support",
    title: "Help and support",
    say: "Look in the guide first. If you are still stuck, contact the people named here.",
    actions: [press("link:/inspect/guide", "Every process, step by step")],
  },

  // ---- Projects
  {
    id: "projects",
    group: "Projects",
    path: "/projects",
    title: "Your projects",
    say: "Open a project to see everything in it. JAGS staff can add a new one.",
    actions: [press("link:/inspect/projects/new", "Add a new project"), find("For a project"), press("link:/inspect/projects/#", "Open this project")],
  },
  {
    id: "project",
    group: "Projects",
    path: "/projects/#",
    title: "One project",
    say: "The home page of this project. The numbers are the order of the work, from its first company to the Data Book.",
    actions: [
      press("text:Edit project details", "Check the name and dates"),
      press("text:+ Add party", "Add each company"),
      press("text:Members", "Add people to a company"),
      press("text:Review & ITP rules", "Choose who may write plans"),
      press("text:Inspection settings", "Add the places on site"),
      press("link:/inspect/vault?project=#", "Add the documents"),
      press("link:/inspect/projects/#?tab=registers", "Record instruments and welders"),
      press("link:/inspect/projects/#?tab=itps", "Make the inspection plans"),
      press("link:/inspect/start-work?project=#", "Do the inspections"),
      press("link:/inspect/projects/#?tab=ncrs", "Close the NCRs"),
      press("link:/inspect/projects/#?tab=punch-list", "Clear the punch list"),
      press("link:/inspect/projects/#?tab=data-book", "Make the Data Book"),
    ],
  },
  {
    id: "registers",
    group: "Projects",
    path: "/projects/#/registers",
    title: "Registers",
    say: "Lists of instruments, welders, materials and certificates, with their expiry dates. An expired entry holds up the Data Book.",
    actions: [
      choose("text:Calibration", "Which list you need"),
      press("text:+ Add an entry", "Add one by hand"),
      press("text:Read entries from a certificate with AI", "Let AI read the certificate"),
      press("text:Import / export CSV", "Add many from Excel"),
      find("For an entry"),
    ],
  },
  {
    id: "project-reports",
    group: "Projects",
    path: "/projects/#/reports",
    title: "Reports of this project",
    say: "Every report of this project in one place. Open one to read, print or download it.",
    actions: [press("text:View / Download", "Open this report")],
  },
  {
    id: "kpis",
    group: "Projects",
    path: "/projects/#/kpis",
    title: "Quality numbers",
    say: "How the project is doing. Red needs attention. Open a number to see what is behind it.",
    actions: [press("link:/inspect/ncrs*", "See the NCRs behind it"), press("link:/inspect/projects/#/data-book*", "See what the Data Book still needs"), find("In the open items")],
  },
  {
    id: "activity",
    group: "Projects",
    path: "/projects/#/activity",
    title: "What happened in this project",
    say: "Newest first. Choose a type and press Apply to see less.",
    actions: [choose("name:cat", "What to show"), press("text:Apply", "Show the result")],
  },
  {
    id: "audit-log",
    group: "Projects",
    path: "/projects/#/audit-log",
    title: "Who changed what",
    say: "The full history of changes, for audits. It cannot be edited.",
    actions: [choose("name:cat", "What to show"), choose("name:actor", "Who did it"), press("text:Apply", "Show the result"), press("text:Export PDF", "Save it for the auditor")],
  },
  {
    id: "project-guide",
    group: "Projects",
    path: "/projects/#/guide",
    title: "Guide to this project",
    say: "Who is on this project, what each one does, and what you do next.",
    actions: [press("link:/inspect/projects/#/punch-list*", "See what is still open")],
  },
  {
    id: "walkdown",
    group: "Projects",
    path: "/projects/#/punch-list/walkdowns/#",
    title: "Site walk-down",
    say: "The punch items found on this walk. Print it for the people who fix them.",
    actions: [],
  },

  // ---- Plans and inspections
  {
    id: "itps",
    group: "Plans and inspections",
    path: "/itps",
    title: "Inspection plans (ITPs)",
    say: "Every inspection plan and how far its sign-offs are. Open one to work on it.",
    actions: [
      press("link:/inspect/itps/new", "Make a new plan"),
      find("For a plan"),
      press("link:/inspect/itps?status=under_review", "Plans waiting for approval"),
      press("link:?itp=#*", "Open this plan"),
      { do: "press", target: "link:/inspect/itps/#", label: "Open this plan", fallback: true },
    ],
  },
  {
    id: "itp-checklists",
    group: "Plans and inspections",
    path: "/itps/#/checklists",
    title: "Checklists of this plan",
    say: "One checklist for each activity. Open one to start its inspection.",
    actions: [press("link:/inspect/checklists/#*", "Open this checklist")],
  },
  {
    id: "itp-print",
    group: "Plans and inspections",
    path: "/itps/print",
    title: "Print the list of plans",
    say: "Check the list, then print it or save it as a PDF.",
    actions: [press("text:Print / Save as PDF", "Print it")],
  },
  {
    id: "inspections",
    group: "Plans and inspections",
    path: "/inspections",
    title: "Inspections",
    say: "Every inspection and its result. Open one to continue it, or to issue its release note.",
    actions: [
      find("For an inspection"),
      press("link:/inspect/inspections?result=in_progress", "The ones not finished"),
      press("link:/inspect/inspections?result=fail", "The ones that failed"),
      press("link:/inspect/inspections/#", "Open this inspection"),
    ],
  },
  {
    id: "standalone",
    group: "Plans and inspections",
    path: "/standalone",
    title: "Standalone jobs",
    say: "A single test or inspection that is not part of a plan, such as a factory test.",
    actions: [press("link:/inspect/standalone/new", "Add a new one"), find("For a job"), press("link:/inspect/standalone/#", "Open this job")],
  },
  {
    id: "standalone-new",
    group: "Plans and inspections",
    path: "/standalone/new",
    title: "New standalone job",
    say: "Fill in the numbered boxes, then press the last button. Everything else is optional.",
    form: true,
    actions: [
      choose("name:project_id", "Project"),
      choose("name:assignment_type", "Type of test"),
      fill("name:equipment_description", "What is tested"),
      fill("name:assignment_date", "Date"),
      press("text:Create assignment"),
    ],
  },
  {
    id: "standalone-one",
    group: "Plans and inspections",
    path: "/standalone/#",
    title: "One standalone job",
    say: "Add the results and photos, then finish it. A conditional pass stays open until its items are cleared.",
    actions: [],
  },
  {
    id: "master-library",
    group: "Plans and inspections",
    path: "/itp-master",
    title: "Master ITP library",
    say: "Ready-made plans to copy into a project. Only JAGS sees this.",
    actions: [press("link:/inspect/itp-master/proposals", "Check suggestions from the team"), find("For a template"), press("link:/inspect/itp-master/#", "Open this template")],
  },
  {
    id: "master-template",
    group: "Plans and inspections",
    path: "/itp-master/#",
    title: "One master template",
    say: "Check the activities before you use it. A new project plan copies them.",
    actions: [],
  },
  {
    id: "master-proposals",
    group: "Plans and inspections",
    path: "/itp-master/proposals",
    title: "Suggestions for the library",
    say: "Read each suggested change, then approve it or send it back with a reason.",
    actions: [press("text:Approve", "Accept this change"), press("text:Reject", "Send it back")],
  },

  // ---- Problems
  {
    id: "ncrs",
    group: "Problems",
    path: "/ncrs",
    title: "Non-conformances (NCRs)",
    say: "Work that does not meet the requirement. Open one to see whose turn it is.",
    actions: [
      press("link:/inspect/ncrs/new", "Report a problem"),
      find("For an NCR"),
      press("link:/inspect/ncrs?overdue=1", "The late ones"),
      press("link:/inspect/ncrs?status=pending_verification", "Fixed, waiting to be checked"),
      press("link:/inspect/ncrs/#", "Open this NCR"),
    ],
  },
  {
    id: "observations",
    group: "Problems",
    path: "/observations",
    title: "Observations",
    say: "Small issues and improvements. One can be raised to an NCR if it gets serious.",
    actions: [press("text:+ Raise observation", "Report one"), find("For an observation"), press("link:/inspect/ncrs/#", "Open this observation")],
  },
  {
    id: "scorecard",
    group: "Problems",
    path: "/ncrs/scorecard",
    title: "Vendor scorecard",
    say: "Which companies have the most NCRs, and how fast they close them.",
    actions: [press("link:/inspect/ncrs", "Go to the NCRs")],
  },

  // ---- Documents and reports
  {
    id: "reports-documents",
    group: "Documents and reports",
    path: "/reports-documents",
    title: "Reports and documents",
    say: "Choose a project, then open the report, Data Book or handover you need.",
    actions: [choose("name:project", "Project"), fill("name:q", "Words to look for"), press("text:Apply filters", "Show the result"), press("link:/inspect/projects/#/data-book*", "Open the Data Book")],
  },
  {
    id: "vault",
    group: "Documents and reports",
    path: "/vault",
    title: "Document vault",
    say: "The project's documents, in folders. Open a folder to add a file.",
    actions: [choose("name:project", "Project"), press("link:/inspect/vault/#/pending*", "Documents waiting for approval"), press("link:/inspect/vault/#/#", "Open this folder")],
  },
  {
    id: "vault-pending",
    group: "Documents and reports",
    path: "/vault/#/pending",
    title: "Documents waiting for approval",
    say: "Open each document, check it, then approve or reject it. You cannot approve your own upload.",
    actions: [press("link:/inspect/vault/#/document/#*", "Open and read it"), press("text:Approve", "If it is right"), press("text:Reject", "If it is wrong, with a reason")],
  },
  {
    id: "document",
    group: "Documents and reports",
    path: "/vault/#/document/#",
    title: "One document",
    say: "Read the document and its earlier versions. Its status shows if it is approved.",
    actions: [],
  },
  {
    id: "document-compare",
    group: "Documents and reports",
    path: "/vault/#/document/#/compare",
    title: "Compare two versions",
    say: "See what changed between two versions of the same document.",
    actions: [],
  },

  // ---- Settings
  {
    id: "settings",
    group: "Settings",
    path: "/settings",
    title: "Settings",
    say: "For a new client, go in this order: the client, its record numbers, its people. The rest can wait.",
    actions: [
      press("link:/inspect/settings?section=clients", "Add the client"),
      press("link:/inspect/settings?section=numbering", "Set the record numbers"),
      press("link:/inspect/settings?section=staff-access", "Give people access"),
      press("link:/inspect/settings?section=how-to", "Every process, step by step"),
    ],
  },
  {
    id: "manage",
    group: "Settings",
    path: "/manage",
    title: "Manage your organisation",
    say: "Your own people, teams and settings in one place.",
    actions: [press("link:/inspect/settings*", "Open the settings")],
  },
  setting("staff-access", "Give a person access", "Create the account, then add a grant: that decides which project and role the person has.", [
    fill("name:full_name", "The person's name"),
    fill("name:email", "Their work email"),
    choose("name:staff_role", "What they do"),
    press("text:Create account"),
  ], true),
  setting("roles", "Custom roles", "Make a role only when the normal ones do not fit. Then tick what it may do.", [fill("name:name", "Name of the role"), press("text:Create role")], true),
  setting("teams", "Staff teams", "Group your own staff, and name one lead for each team.", [fill("name:name", "Name of the team"), press("text:+ Create team")], true),
  setting("client-teams", "Client teams", "Group the client's people, so work goes to the right ones.", [
    choose("name:org", "Client organisation"),
    fill("name:name", "Name of the team"),
    press("text:+ Create team"),
  ], true),
  setting("clients", "Add a client organisation", "Do this first for a new client. Projects and people are added to it after.", [
    fill("name:name", "Company name"),
    fill("name:slug", "Short name, small letters"),
    choose("name:engagement_mode", "How you work with them"),
    choose("name:engagement_scope", "Who manages the quality work"),
    press("text:Create organisation"),
  ], true),
  setting("module-licensing", "Switch features on or off", "Choose the client, then tick the features they may use. It works at once.", [choose("name:org", "Client organisation"), { do: "tick", target: "name:is_licensed", label: "This feature" }]),
  setting("plans", "Plans and seats", "How many people each client may add.", [choose("name:plan_tier", "Plan"), fill("name:seat_limit", "Number of people"), press("text:Save plan")]),
  setting("checklist-library", "Checklist library", "Make a checklist once and use it in every plan.", [fill("name:title", "Name of the checklist"), choose("name:discipline_id", "Type of work"), press("text:Build new template")], true),
  {
    id: "checklist-template",
    group: "Settings",
    path: "/organisation/checklist-library/#",
    title: "One checklist template",
    say: "Add the questions the inspector answers. Keep each one to a single check.",
    actions: [],
  },
  setting("intervention-levels", "Sign-off levels", "Hold stops the work until signed. Witness means the party may watch. Add a level only if a client needs it.", [choose("name:org", "Client organisation"), press("text:Add level", "Add another level")]),
  setting("root-causes", "NCR root causes", "The list people choose from when they write why a problem happened.", [fill("name:label", "The root cause"), press("text:Add category")]),
  setting("numbering", "Record numbers", "How ITP, NCR and inspection numbers look. Set it before the first record: old numbers do not change.", [
    choose("name:org", "Client organisation"),
    fill("name:client_code", "Client code"),
    fill("name:originator_code", "Your company code"),
    press("text:Check code for duplicates"),
    press("text:Save", "Save the numbers"),
  ]),
  setting("branding", "Logo and colours", "What the client sees on screens and reports.", [
    choose("name:org", "Client organisation"),
    fill("name:brand_primary_color", "Main colour"),
    press("text:Save brand colors"),
    { do: "add", target: "name:logo_file", label: "The logo" },
    press("text:Upload logo"),
  ]),
  setting("terminology", "Your own words", "Change a word everywhere, for example what you call an Observation.", [fill("name:singular", "The word for one"), fill("name:plural", "The word for many"), press("text:Save", "Save this word"), press("text:Reset to default", "Go back to the normal word")]),
  setting("automation", "Automatic reminders", "The app sends these by itself. Choose how many hours to wait.", [choose("name:org", "Client organisation"), { do: "tick", target: "name:enabled", label: "This reminder" }, fill("name:threshold_hours", "Hours to wait"), press("text:Save", "Save this reminder")]),
  setting("reporting", "Client reports", "Make the weekly or monthly report for a project.", [
    choose("name:org", "Client organisation"),
    choose("name:project_id", "Project"),
    press("text:Generate monthly report pack"),
    press("text:Generate weekly report pack"),
  ]),
  setting("insights", "Trends across projects", "Problems that keep coming back, over all projects.", [press("text:Export portfolio summary (PDF)", "Save it as a PDF")]),
  setting("usage", "Usage and cost", "What AI and PDFs cost in the last 30 days. Nothing to fill in here.", []),
  setting("system-health", "Is everything working?", "Green is fine. If something is red, read the line under it first.", []),
  setting("traceability", "Look up any record", "Type a number to see the full history of that ITP, NCR or inspection.", [fill("name:q", "The record number"), press("text:Look up", "See its history")], true),
  setting("retention", "How long files are kept", "Set the largest upload, and after how many years old files are listed for removal.", [choose("name:org", "Client organisation"), fill("name:max_upload_mb", "Largest file, in MB"), press("text:Save upload limit"), press("text:Save retention rule")]),
  setting("data-requests", "Requests about personal data", "When a person asks what you hold about them, look them up here.", [fill("name:q", "Their name or email"), press("text:Look up", "Find their data")], true),
  setting("orphan-photos", "Photos nobody uses", "Uploaded photos that are not linked to a record. Check before you remove one.", []),
  setting("how-to", "Every process, step by step", "Choose what you want to do and follow the numbers. The same numbers show on the real page.", []),
];

const ID = "[0-9a-f-]{36}";
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "/ncrs/#" matches one record, "/vault*" anything after it. */
export function addressPattern(pattern: string): RegExp {
  return new RegExp(`^${pattern.split(/([#*])/).map((p) => (p === "#" ? ID : p === "*" ? ".*" : escape(p))).join("")}$`);
}

/** The tabs of a project show the same lists as these pages. */
const TAB_PAGES: Record<string, string> = { itps: "/itps", ncrs: "/ncrs", observations: "/observations" };

/** The guide for an address, or null. `section` is the ?section= of the Settings page, `tab` the ?tab= of a project. */
export function pageGuideFor(pathname: string, section: string | null, tab: string | null = null): PageGuideEntry | null {
  let path = pathname.replace(/^\/inspect/, "").replace(/\/$/, "");
  const own = /^\/organisation\/([a-z-]+)$/.exec(path);
  if (own) [path, section] = ["/settings", own[1]];
  if (tab && tab !== "overview" && addressPattern("/projects/#").test(path)) path = TAB_PAGES[tab] ?? `${path}/${tab}`;
  const hits = PAGE_GUIDES.filter((g) => addressPattern(g.path).test(path));
  return hits.find((g) => g.section === (section ?? undefined)) ?? hits.find((g) => !g.section) ?? null;
}

/** Where to open the page from the guide, or null when it needs one record first. */
export const pageHref = (g: PageGuideEntry) => (g.path.includes("#") ? null : `/inspect${g.path}${g.section ? `?section=${g.section}` : ""}`);
