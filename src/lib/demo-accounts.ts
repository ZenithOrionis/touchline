export interface DemoAccountOption {
  label: string;
  roleLabel: string;
  email: string;
  summary: string;
}

export const DEMO_ACCOUNTS: DemoAccountOption[] = [
  {
    label: "Mason Reid",
    roleLabel: "Adult Player (22 · CM)",
    email: "mason.reid@touchline.demo",
    summary: "Public adult profile, open to trials, can post & apply",
  },
  {
    label: "Chloe Hart",
    roleLabel: "Adult Player (20 · Women's ST)",
    email: "chloe.hart@touchline.demo",
    summary: "Adult women's striker, active applications",
  },
  {
    label: "Jayden Cole",
    roleLabel: "Approved Minor (U16 · RW)",
    email: "jayden.cole@touchline.demo",
    summary: "Guardian-approved 15yo; visible only to verified clubs",
  },
  {
    label: "Ruby Patel",
    roleLabel: "Pending Minor (U15 · CM)",
    email: "ruby.patel@touchline.demo",
    summary: "Pending guardian consent; profile hidden & cannot apply",
  },
  {
    label: "Claire Cole",
    roleLabel: "Guardian (Approved)",
    email: "claire.cole@touchline.demo",
    summary: "Linked guardian for Jayden Cole; sees applications & messages",
  },
  {
    label: "Anil Patel",
    roleLabel: "Guardian (Pending)",
    email: "anil.patel@touchline.demo",
    summary: "Has pending consent request for Ruby Patel",
  },
  {
    label: "Alderwick United",
    roleLabel: "Verified Club Admin",
    email: "alderwick.admin@touchline.demo",
    summary: "Verified club; can publish trials, review applicants, search players",
  },
  {
    label: "Northgate Rovers",
    roleLabel: "Verified Club Admin",
    email: "northgate.admin@touchline.demo",
    summary: "Second verified club for cross-club isolation testing",
  },
  {
    label: "Bramley Town",
    roleLabel: "Pending Club Admin",
    email: "bramley.admin@touchline.demo",
    summary: "Unverified/pending club; blocked from publishing trials & player search",
  },
  {
    label: "Platform Admin",
    roleLabel: "Platform Admin",
    email: "admin@touchline.demo",
    summary: "Verify clubs, review reports, suspend/unsuspend accounts",
  },
];
