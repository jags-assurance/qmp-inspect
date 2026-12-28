/**
 * The numbered "how to" for each work page, shown by <PageHint> while the guide is On. Text in double quotes is a
 * button or field name exactly as it is on the screen; lib/guide/__tests__/hints.test.ts checks that it still exists.
 */
export const PAGE_HINTS = {
  checklist: {
    title: "How to do this inspection",
    steps: [
      'Press "Use live location" or pick a project location, then "Start inspection".',
      'Answer every item Yes, No or N/A. Add a photo or document where an item says "Evidence needed".',
      "Type your printed name and draw your signature.",
      'Press "Complete inspection" and confirm. The record is locked after that.',
    ],
  },
  itp: {
    title: "How to work with this ITP",
    steps: [
      "Press an activity to open it. It shows what to check, who signs and the documents.",
      'JAGS staff press "Notify" to ask one party, or "Notify all pending" to ask every party.',
      "When it is your turn, open the activity and sign your own company's point.",
    ],
  },
  activity: {
    title: "How to finish this activity",
    steps: [
      'JAGS staff press "Notify" so the party knows it is their turn.',
      'The party presses "Sign off". JAGS staff can use "Sign off on behalf of this party", with a reason.',
      'Under "Documents and records", open the documents button and press "+ Link evidence document".',
    ],
  },
  ncr: {
    title: "How to close this NCR",
    steps: [
      'Fill in the root cause, corrective action and preventive action, then press "Save progress".',
      "Add at least one photo or document of the fix.",
      'Press "Send for verification". JAGS then checks the fix.',
      'The verifier fills in "Verification of effectiveness" and presses "Verify and close NCR".',
    ],
  },
  punch: {
    title: "How to close a punch item",
    steps: [
      'Open the item and press "Mark resolved".',
      'Say what was done and add a photo of the fix, then press "Confirm resolved".',
      'A different person checks it on site and presses "Verify & close".',
    ],
  },
  databook: {
    title: "How to make and hand over the Data Book",
    steps: [
      'JAGS staff press "+ New Data Book". "Generate draft book now" gives a draft PDF to check.',
      'Fix the red items under "Ready to generate?", then press "Compile Data Book".',
      "Generate the PDF again after compiling. The earlier one is stamped DRAFT.",
      'Choose the final file under "Package file" and press "Issue for handover". The client is told.',
    ],
  },
  handover: {
    title: "How the client accepts a handover",
    steps: [
      "Download the package and check it.",
      'Press "Acknowledge receipt". Fill in the name and company, and draw the signature.',
      'Tick the box and press "Confirm acceptance". It cannot be undone.',
    ],
  },
  vault: {
    title: "How to add a document",
    steps: [
      "Choose one or more files. The title is filled in from the file name.",
      'Reference, revision, date and notes are under "More details (optional)". They are not needed.',
      'Press "Upload". Someone else then approves the document.',
    ],
  },
} satisfies Record<string, { title: string; steps: string[] }>;

export type PageHintKey = keyof typeof PAGE_HINTS;
