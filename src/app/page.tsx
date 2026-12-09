import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Fraunces, IBM_Plex_Mono, Instrument_Sans, Tiro_Devanagari_Sanskrit } from "next/font/google";
import { ArrowRight } from "lucide-react";
import { Globe } from "@/components/home/Globe";
import { WorkflowExplorer } from "@/components/home/WorkflowExplorer";

const display = Fraunces({
  subsets: ["latin", "latin-ext"],
  axes: ["opsz", "SOFT"],
  variable: "--hp-display",
  display: "swap",
});
const sans = Instrument_Sans({ subsets: ["latin", "latin-ext"], variable: "--hp-sans", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], variable: "--hp-mono", display: "swap" });
const deva = Tiro_Devanagari_Sanskrit({
  subsets: ["devanagari"],
  weight: "400",
  variable: "--hp-deva",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "VaidyaOS · clinic software for Ayurveda",
  description:
    "Appointments, Ayurvedic and modern case records, prescriptions with kala and anupana, panchakarma, pharmacy and billing, for Ayurvedic clinics with one branch or many.",
};

const M = "font-[family-name:var(--hp-mono)]";

/* ----------------------------------------------------------------------------- content */

const ASHTAVIDHA: Array<[string, string, string]> = [
  ["नाडी", "Nadi", "pulse"],
  ["मूत्र", "Mutra", "urine"],
  ["मल", "Mala", "stool"],
  ["जिह्वा", "Jihva", "tongue"],
  ["शब्द", "Shabda", "voice"],
  ["स्पर्श", "Sparsha", "skin, touch"],
  ["दृक्", "Drik", "eyes"],
  ["आकृति", "Akriti", "build"],
];

const DASHAVIDHA: Array<[string, string, string]> = [
  ["प्रकृति", "Prakriti", "constitution"],
  ["विकृति", "Vikriti", "present imbalance"],
  ["सार", "Sara", "tissue excellence"],
  ["संहनन", "Samhanana", "compactness"],
  ["प्रमाण", "Pramana", "proportions"],
  ["सात्म्य", "Satmya", "habituation"],
  ["सत्त्व", "Sattva", "mental strength"],
  ["आहारशक्ति", "Ahara shakti", "capacity for food"],
  ["व्यायामशक्ति", "Vyayama shakti", "capacity for exercise"],
  ["वय", "Vaya", "age"],
];

const FEATURE_GROUPS: Array<{ title: string; items: string[] }> = [
  {
    title: "Front desk",
    items: [
      "Appointment board: scheduled, waiting, in consultation, completed",
      "A timeline for each doctor, and a searchable list",
      "Clash check when booking; move a visit to another doctor",
      "Doctors’ working hours and leave, per branch",
      "Your own booking page, with a requests inbox",
    ],
  },
  {
    title: "Case records",
    items: [
      "Modern findings: complaints, history, pulse, BP, temperature, systemic examination, investigations",
      "Ashtavidha and Dashavidha pariksha on every visit",
      "Dosha state, affected dhatu, srotodushti, agni, ama, koshtha and nidana",
      "Diagnosis, and the full visit history of each patient",
      "Patient registry, searchable by name or phone",
    ],
  },
  {
    title: "Prescriptions",
    items: [
      "Medicines from your own stock, or written by hand",
      "Dose, frequency, kala, anupana, duration and quantity",
      "Follow-up date, and printing straight from the visit",
      "Start a panchakarma plan from the same screen",
    ],
  },
  {
    title: "Panchakarma",
    items: [
      "Treatment plans with a day-by-day schedule",
      "Mark each day done or missed",
      "Complete or cancel a plan, with the history kept",
    ],
  },
  {
    title: "Pharmacy and stock",
    items: [
      "A dispensing queue of everything prescribed",
      "Quantity and discount per item, flat or percentage",
      "Stock per branch or clinic-wide, with a low-stock count",
      "Restock, expiry and corrections with a reason, on a full stock ledger",
    ],
  },
  {
    title: "Billing",
    items: [
      "Each doctor’s consultation fee, added on its own",
      "Invoice numbers per financial year: INV/2026‑27/00001",
      "Cash, UPI, card, bank transfer; a list of what is still unpaid",
      "Cancellation only with a reason; today’s revenue for those allowed to see it",
    ],
  },
  {
    title: "Clinic and team",
    items: [
      "Several branches under one clinic, with staff access per branch",
      "Four roles: admin, doctor, receptionist, pharmacist",
      "Clinic profile and time zone",
      "An audit log of who changed what, and when",
    ],
  },
];

const SECURITY: Array<[string, string]> = [
  [
    "Separated by clinic",
    "Every request is checked against the signed-in clinic and its branches, and the database itself refuses a record that points into another clinic.",
  ],
  [
    "The right screens for each role",
    "Doctors see clinical work, the pharmacy sees dispensing, the front desk sees the day. Revenue is shown only to people allowed to see it.",
  ],
  [
    "Sessions you control",
    "Signing out ends the session on the server. Changing a password signs out every other device.",
  ],
  [
    "Guarded sign-in",
    "Passwords are stored hashed, never in plain text. Repeated failed sign-ins and floods of booking requests are blocked for a while.",
  ],
  [
    "An audit trail",
    "Prescriptions, dispensing, invoices, stock, staff and visit changes are recorded with who did it and when.",
  ],
  [
    "Money that adds up",
    "Amounts are kept in paise, so totals never drift, and a double click can’t record a payment or a dispense twice.",
  ],
  ["Nightly backups", "The clinic database is backed up every night and the last two weeks are kept."],
  ["HTTPS only", "Sign-in cookies only travel over an encrypted connection."],
];

/* ---------------------------------------------------------------------------- pieces */

function Kicker({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <p className={`${M} text-[12px] uppercase tracking-[0.18em] ${dark ? "text-[var(--hp-gold)]" : "text-[var(--hp-accent-ink)]"}`}>
      {children}
    </p>
  );
}

function SectionHead({ index, kicker, title, lede, dark }: { index: string; kicker: string; title: ReactNode; lede?: string; dark?: boolean }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <Kicker dark={dark}>
        <span className="tabular-nums">{index}</span>
        <span className="mx-2 opacity-50">/</span>
        {kicker}
      </Kicker>
      <div>
        <h2
          className={`hp-display text-balance text-[36px] font-light leading-[1.06] tracking-[-0.015em] sm:text-[48px] ${
            dark ? "text-[var(--hp-cream)]" : "text-[var(--hp-ink)]"
          }`}
        >
          {title}
        </h2>
        {lede ? (
          <p className={`mt-5 max-w-[40rem] text-[17px] leading-relaxed ${dark ? "text-[var(--hp-cream)]/65" : "text-[var(--hp-muted)]"}`}>
            {lede}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Glossary({
  title,
  gloss,
  deva: devaTitle,
  rows,
}: {
  title: string;
  gloss: string;
  deva: string;
  rows: Array<[string, string, string]>;
}) {
  return (
    <div>
      <div className="flex items-end justify-between gap-4 border-b border-[var(--hp-cream)]/15 pb-4">
        <h3 className="hp-display text-[24px] font-light leading-tight text-[var(--hp-cream)]">
          {title}
          <span className={`mt-1 block ${M} text-[11px] font-normal uppercase tracking-[0.14em] text-[var(--hp-cream)]/50`}>{gloss}</span>
        </h3>
        <span lang="sa" className="whitespace-nowrap font-[family-name:var(--hp-deva)] text-[20px] text-[var(--hp-gold)]/80">
          {devaTitle}
        </span>
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-px p-0 sm:grid-cols-4">
        {rows.map(([d, t, g]) => (
          <li key={t} className="border-b border-[var(--hp-cream)]/10 py-5 pr-4">
            <span lang="sa" className="block font-[family-name:var(--hp-deva)] text-[30px] leading-none text-[var(--hp-cream)]">
              {d}
            </span>
            <span className="mt-3 block text-[14px] text-[var(--hp-cream)]/85">{t}</span>
            <span className={`mt-1 block ${M} text-[11px] uppercase tracking-[0.1em] text-[var(--hp-cream)]/45`}>{g}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const primaryBtn =
  "inline-flex items-center gap-2 rounded-[3px] px-6 py-3.5 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4";

/* ------------------------------------------------------------------------------ page */

export default function Home() {
  const year = new Date().getFullYear();
  return (
    <div className={`hp ${display.variable} ${sans.variable} ${mono.variable} ${deva.variable} min-h-screen w-full`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[3px] focus:bg-[var(--hp-cream)] focus:px-4 focus:py-2 focus:text-[var(--hp-ink)]"
      >
        Skip to content
      </a>

      {/* ---------------------------------------------------------------- hero */}
      <div className="relative overflow-hidden bg-[var(--hp-night)] text-[var(--hp-cream)]">
        <header className="relative z-10 mx-auto flex max-w-[1240px] items-center justify-between gap-6 px-6 py-6 sm:px-10">
          <Link href="/" className="flex items-baseline gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--hp-gold)]">
            <span className="hp-display text-[24px] tracking-[-0.01em]">VaidyaOS</span>
            <span className={`${M} hidden text-[10.5px] uppercase tracking-[0.16em] text-[var(--hp-cream)]/45 sm:inline`}>by Weblystics</span>
          </Link>
          <nav aria-label="Main" className="flex items-center gap-6 text-[14px] sm:gap-7">
            <a href="#workflow" className="hidden text-[var(--hp-cream)]/70 transition-colors hover:text-[var(--hp-cream)] md:inline">
              How it works
            </a>
            <a href="#features" className="hidden text-[var(--hp-cream)]/70 transition-colors hover:text-[var(--hp-cream)] md:inline">
              Features
            </a>
            <a href="#security" className="hidden text-[var(--hp-cream)]/70 transition-colors hover:text-[var(--hp-cream)] md:inline">
              Security
            </a>
            <Link href="/login" className="text-[var(--hp-cream)]/85 transition-colors hover:text-[var(--hp-cream)]">
              Sign in
            </Link>
            <Link
              href="/signup"
              className="rounded-[3px] border border-[var(--hp-cream)]/25 px-4 py-2 text-[var(--hp-cream)] transition-colors hover:border-[var(--hp-cream)]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hp-gold)]"
            >
              Create your clinic
            </Link>
          </nav>
        </header>

        <section
          aria-labelledby="hero-title"
          className="relative mx-auto grid max-w-[1240px] items-center gap-14 px-6 pb-20 pt-6 sm:px-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-10 lg:pb-28 lg:pt-12"
        >
          <div className="hp-rise">
            <Kicker dark>Clinic software for Ayurveda</Kicker>
            <h1
              id="hero-title"
              className="hp-display mt-6 text-balance text-[44px] font-light leading-[1.02] tracking-[-0.02em] sm:text-[62px] lg:text-[76px]"
            >
              The whole clinic, from <em className="italic text-[var(--hp-gold)]">nadi pariksha</em> to the final invoice.
            </h1>
            <p className="mt-7 max-w-[34rem] text-[18px] leading-relaxed text-[var(--hp-cream)]/72">
              VaidyaOS keeps appointments, Ayurvedic and modern case records, prescriptions with kala and anupana, panchakarma
              plans, the pharmacy and billing in one place, for a single clinic or many branches.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Link
                href="/signup"
                className={`${primaryBtn} bg-[var(--hp-gold)] text-[var(--hp-ink)] hover:bg-[#f1c475] focus-visible:outline-[var(--hp-gold)]`}
              >
                Create your clinic <ArrowRight size={17} strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="text-[15px] text-[var(--hp-cream)]/80 underline decoration-[var(--hp-cream)]/30 underline-offset-[6px] transition-colors hover:text-[var(--hp-cream)] hover:decoration-[var(--hp-cream)]"
              >
                Sign in to your clinic
              </Link>
            </div>

            <dl className="mt-14 grid max-w-[38rem] grid-cols-1 gap-x-8 gap-y-6 border-t border-[var(--hp-cream)]/12 pt-7 sm:grid-cols-3">
              {[
                ["8 + 10", "Ashtavidha and Dashavidha examination fields"],
                ["4 roles", "Admin, doctor, receptionist, pharmacist"],
                ["Branches", "Stock, staff and schedules kept per branch"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="hp-display text-[26px] font-light text-[var(--hp-gold)]">{k}</dt>
                  <dd className="m-0 mt-1.5 text-[13.5px] leading-snug text-[var(--hp-cream)]/60">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="hp-rise-late mx-auto w-full max-w-[540px]">
            <Globe />
            <p className="mt-4 max-w-[30rem] text-[13.5px] leading-relaxed text-[var(--hp-cream)]/55">
              Every clinic runs on its own time zone, so the day’s board, the daily totals and the dates on invoices are right
              wherever the clinic is.
            </p>
          </div>
        </section>
      </div>

      <main id="main">
        {/* ---------------------------------------------------------- workflow */}
        <section id="workflow" aria-labelledby="workflow-title" className="scroll-mt-4">
          <div className="mx-auto max-w-[1240px] px-6 py-24 sm:px-10 lg:py-32">
            <SectionHead
              index="01"
              kicker="A day at the clinic"
              title={<span id="workflow-title">Built around how a clinic actually runs.</span>}
              lede="Follow one patient from the booking request to the paid invoice. Each step hands the work to the next person, so nothing is typed twice."
            />
            <div className="mt-14 lg:mt-20">
              <WorkflowExplorer />
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------- examination */}
        <section id="examination" aria-labelledby="exam-title" className="bg-[var(--hp-forest)] text-[var(--hp-cream)]">
          <div className="mx-auto max-w-[1240px] px-6 py-24 sm:px-10 lg:py-32">
            <SectionHead
              dark
              index="02"
              kicker="The case record"
              title={<span id="exam-title">The examination, as you were taught it.</span>}
              lede="Fields for the classical examinations sit next to the modern ones on the same visit: pulse and blood pressure, nadi and jihva, prakriti and the diagnosis."
            />
            <div className="mt-16 grid gap-16 lg:mt-20">
              <Glossary title="Ashtavidha pariksha" gloss="Eight-fold examination" deva="अष्टविध परीक्षा" rows={ASHTAVIDHA} />
              <Glossary title="Dashavidha pariksha" gloss="Ten-fold examination" deva="दशविध परीक्षा" rows={DASHAVIDHA} />
            </div>
            <p className={`mt-10 ${M} text-[11.5px] uppercase tracking-[0.12em] text-[var(--hp-cream)]/45`}>
              Also on the record: dosha state · dhatu · srotodushti · agni · ama · koshtha · nidana
            </p>
          </div>
        </section>

        {/* ---------------------------------------------------------- features */}
        <section id="features" aria-labelledby="features-title" className="scroll-mt-4">
          <div className="mx-auto max-w-[1240px] px-6 py-24 sm:px-10 lg:py-32">
            <SectionHead
              index="03"
              kicker="Everything in the box"
              title={<span id="features-title">Every part of the practice, in one place.</span>}
              lede="One system for the front desk, the doctors and the pharmacy. This is the complete list."
            />
            <div className="mt-16 grid gap-x-12 gap-y-14 sm:grid-cols-2 lg:mt-20 lg:grid-cols-3">
              {FEATURE_GROUPS.map((g, gi) => (
                <section key={g.title} aria-labelledby={`fg-${gi}`} className="border-t border-[var(--hp-ink)] pt-5">
                  <div className="flex items-baseline gap-3">
                    <span className={`${M} text-[11.5px] tabular-nums text-[var(--hp-muted)]`}>3.{gi + 1}</span>
                    <h3 id={`fg-${gi}`} className="hp-display text-[25px] font-normal leading-tight text-[var(--hp-ink)]">
                      {g.title}
                    </h3>
                  </div>
                  <ul className="m-0 mt-4 list-none p-0">
                    {g.items.map((it) => (
                      <li key={it} className="border-b border-[var(--hp-line)] py-3 text-[15px] leading-snug text-[var(--hp-ink)]/85 last:border-b-0">
                        {it}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              <div className="flex flex-col justify-between border-t border-[var(--hp-ink)] bg-[var(--hp-paper-2)]/60 p-6 lg:col-span-2">
                <p className="hp-display text-[22px] font-light leading-snug text-[var(--hp-ink)]">
                  Built for Ayurvedic clinics in India first: rupees, April-to-March financial years, and kala and anupana on
                  every prescription line.
                </p>
                <Link
                  href="/signup"
                  className="mt-8 inline-flex items-center gap-2 self-start text-[15px] font-medium text-[var(--hp-accent-ink)] underline decoration-[var(--hp-accent)]/40 underline-offset-[6px] hover:decoration-[var(--hp-accent-ink)]"
                >
                  Create your clinic <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------- security */}
        <section id="security" aria-labelledby="security-title" className="scroll-mt-4 bg-[var(--hp-paper-2)]">
          <div className="mx-auto max-w-[1240px] px-6 py-24 sm:px-10 lg:py-32">
            <SectionHead
              index="04"
              kicker="Security"
              title={<span id="security-title">Patient records stay with the clinic that wrote them.</span>}
              lede="What protects your clinic’s data, in plain words."
            />
            <dl className="mt-16 grid gap-x-12 sm:grid-cols-2 lg:mt-20">
              {SECURITY.map(([t, d]) => (
                <div key={t} className="grid gap-2 border-t border-[var(--hp-line)] py-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-6">
                  <dt className="hp-display text-[20px] leading-snug text-[var(--hp-ink)]">{t}</dt>
                  <dd className="m-0 text-[15px] leading-relaxed text-[var(--hp-muted)]">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      {/* --------------------------------------------------------- closing + footer */}
      <footer className="bg-[var(--hp-night)] text-[var(--hp-cream)]">
        <div className="mx-auto max-w-[1240px] px-6 pb-12 pt-24 sm:px-10 lg:pt-32">
          <div className="grid items-end gap-10 border-b border-[var(--hp-cream)]/12 pb-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <h2 className="hp-display text-balance text-[40px] font-light leading-[1.04] tracking-[-0.02em] sm:text-[56px]">
              Open your clinic on VaidyaOS.
            </h2>
            <div>
              <p className="text-[17px] leading-relaxed text-[var(--hp-cream)]/65">
                Create the clinic, add your doctors, front desk and pharmacist, and take the first appointment the same day.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
                <Link
                  href="/signup"
                  className={`${primaryBtn} bg-[var(--hp-gold)] text-[var(--hp-ink)] hover:bg-[#f1c475] focus-visible:outline-[var(--hp-gold)]`}
                >
                  Create your clinic <ArrowRight size={17} strokeWidth={1.75} aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className="text-[15px] text-[var(--hp-cream)]/80 underline decoration-[var(--hp-cream)]/30 underline-offset-[6px] hover:text-[var(--hp-cream)] hover:decoration-[var(--hp-cream)]"
                >
                  Sign in
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-8 pt-10 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <span className="hp-display text-[22px]">VaidyaOS</span>
              <p className={`${M} mt-2 text-[11px] uppercase tracking-[0.14em] text-[var(--hp-cream)]/45`}>Made by Weblystics</p>
            </div>
            <nav aria-label="Footer" className="grid grid-cols-2 gap-x-14 gap-y-2.5 text-[14px] text-[var(--hp-cream)]/65">
              <a href="#workflow" className="hover:text-[var(--hp-cream)]">How it works</a>
              <Link href="/login" className="hover:text-[var(--hp-cream)]">Sign in</Link>
              <a href="#features" className="hover:text-[var(--hp-cream)]">Features</a>
              <Link href="/signup" className="hover:text-[var(--hp-cream)]">Create your clinic</Link>
              <a href="#security" className="hover:text-[var(--hp-cream)]">Security</a>
            </nav>
          </div>
          <p className={`${M} mt-12 text-[11px] text-[var(--hp-cream)]/40`}>© {year} Weblystics. Patients book through each clinic’s own page at /your-clinic/book.</p>
        </div>
      </footer>
    </div>
  );
}
