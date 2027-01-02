// The legal facts only the company can supply. This is the one place to fill in: a value that is still null is left out
// of the public Privacy and Terms pages, so nobody outside ever sees an unfinished line. Have them approved first.
export interface CompanyLegal {
  /** Registered legal name and address. */
  legalName: string | null;
  /** True once the owner and a lawyer approved both pages; until then they say "Draft". */
  approved: boolean;
  /** Name and role of the person for personal data. */
  dataContact: string | null;
  /** For example "30 days". */
  responseTime: string | null;
  /** Where data is stored and how transfers are covered. */
  dataLocation: string | null;
  legalBasis: string | null;
  /** How long quality records and personal data are kept. */
  retention: string | null;
  liability: string | null;
  governingLaw: string | null;
}

export const COMPANY: CompanyLegal = {
  legalName: null,
  approved: false,
  dataContact: null,
  responseTime: null,
  dataLocation: null,
  legalBasis: null,
  retention: null,
  liability: null,
  governingLaw: null,
};

export const OPERATOR_NAME = COMPANY.legalName ?? "JAGS Assurance";
