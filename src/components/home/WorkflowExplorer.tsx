"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

type Stage = { key: string; title: string; line: string; slip: ReactNode };

const mono = "font-[family-name:var(--hp-mono)]";
const serif = "font-[family-name:var(--hp-display)]";

function SlipHead({ label, meta }: { label: string; meta: string }) {
  return (
    <div className={`flex flex-col gap-1 border-b border-[var(--hp-line)] pb-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 ${mono} text-[11px] uppercase tracking-[0.14em]`}>
      <span className="text-[var(--hp-ink)]">{label}</span>
      <span className="text-[var(--hp-muted)]">{meta}</span>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: ReactNode; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-4 border-b border-dashed border-[var(--hp-line)] py-2.5 last:border-b-0 sm:grid-cols-[8.5rem_1fr]">
      <dt className={`${mono} text-[11.5px] uppercase tracking-[0.1em] text-[var(--hp-muted)]`}>{k}</dt>
      <dd className={`m-0 text-[15px] ${strong ? "font-medium text-[var(--hp-ink)]" : "text-[var(--hp-ink)]/85"}`}>{v}</dd>
    </div>
  );
}

const STAGES: Stage[] = [
  {
    key: "booking",
    title: "Booking",
    line: "Patients ask for a time on your clinic’s own page. Requests land in an inbox; nothing is confirmed until someone calls back.",
    slip: (
      <>
        <SlipHead label="Booking request" meta="/shanti-ayurveda/book" />
        <dl className="m-0 mt-1">
          <Row k="Name" v="Anjali Rao" strong />
          <Row k="Phone" v="+91 98450 •• •• 10" />
          <Row k="Preferred" v="Thursday, 11:30" />
          <Row k="Message" v="Knee pain for three weeks, worse in the morning." />
          <Row k="Status" v={<span className="text-[var(--hp-accent-ink)]">New · awaiting call‑back</span>} />
        </dl>
        <p className={`mt-5 ${mono} text-[11.5px] text-[var(--hp-muted)]`}>Convert → appointment with Dr. Iyer, Thu 11:30</p>
      </>
    ),
  },
  {
    key: "frontdesk",
    title: "Front desk",
    line: "One board from arrival to checkout, a timeline per doctor, and a clash check that stops double-booking.",
    slip: (
      <>
        <SlipHead label="Today · Main branch" meta="Board" />
        <div className="mt-4 grid grid-cols-4 gap-px overflow-hidden rounded-[2px] border border-[var(--hp-line)] bg-[var(--hp-line)]">
          {[
            ["Scheduled", "6"],
            ["Waiting", "2"],
            ["In consultation", "1"],
            ["Completed", "9"],
          ].map(([k, n]) => (
            <div key={k} className="bg-[var(--hp-slip)] px-3 py-3">
              <div className={`${serif} text-[28px] leading-none text-[var(--hp-ink)]`}>{n}</div>
              <div className={`mt-2 ${mono} text-[10.5px] uppercase tracking-[0.1em] text-[var(--hp-muted)]`}>{k}</div>
            </div>
          ))}
        </div>
        <dl className="m-0 mt-4">
          <Row k="10:30" v="R. Menon · follow-up · Dr. Iyer" />
          <Row k="11:00" v="S. Kulkarni · new patient · Dr. Nair" />
          <Row
            k="11:30"
            v={<span className="text-[var(--hp-clay)]">Dr. Iyer is already booked 11:30–11:45. Pick another slot or doctor.</span>}
          />
        </dl>
      </>
    ),
  },
  {
    key: "consultation",
    title: "Consultation",
    line: "Modern findings and the Ayurvedic examination side by side, on the same visit, with the diagnosis.",
    slip: (
      <>
        <SlipHead label="Visit · R. Menon, 54" meta="Dr. Iyer" />
        <div className="mt-1 grid gap-x-8 sm:grid-cols-2">
          <dl className="m-0">
            <Row k="Complaint" v="Joint pain, morning stiffness" />
            <Row k="BP" v="128/84 mmHg" />
            <Row k="Pulse" v="78 / min" />
            <Row k="Temp" v="98.4 °F" />
          </dl>
          <dl className="m-0">
            <Row k="Nadi" v="Vata–Kapha" />
            <Row k="Jihva" v="Sama (coated)" />
            <Row k="Agni" v="Manda" />
            <Row k="Koshtha" v="Krura" />
          </dl>
        </div>
        <p className="mt-4 text-[15px] text-[var(--hp-ink)]">
          <span className={`${mono} mr-3 text-[11.5px] uppercase tracking-[0.1em] text-[var(--hp-muted)]`}>Diagnosis</span>
          Amavata
        </p>
      </>
    ),
  },
  {
    key: "prescription",
    title: "Prescription",
    line: "Medicines from your own stock or written by hand, with dose, kala, anupana and duration. Printed in one click.",
    slip: (
      <>
        <SlipHead label="Rx · R. Menon" meta="Follow-up in 30 days" />
        <ol className="m-0 mt-2 list-none p-0">
          {[
            ["Simhanada Guggulu", "2 tab · twice daily · after food · with warm water · 30 days", "120"],
            ["Rasnasaptaka Kashaya", "15 ml · twice daily · before food · with equal water · 30 days", "2"],
            ["Kottamchukkadi Taila", "local application · at night · 30 days", "1"],
          ].map(([name, how, qty], i) => (
            <li key={name} className="grid grid-cols-[1.5rem_1fr_auto] items-baseline gap-3 border-b border-dashed border-[var(--hp-line)] py-3 last:border-b-0">
              <span className={`${mono} text-[11px] text-[var(--hp-muted)]`}>{i + 1}.</span>
              <span>
                <span className={`${serif} block text-[18px] text-[var(--hp-ink)]`}>{name}</span>
                <span className="mt-0.5 block text-[14px] text-[var(--hp-ink)]/75">{how}</span>
              </span>
              <span className={`${mono} text-[12px] tabular-nums text-[var(--hp-muted)]`}>× {qty}</span>
            </li>
          ))}
        </ol>
      </>
    ),
  },
  {
    key: "pharmacy",
    title: "Pharmacy",
    line: "The pharmacist sees what was prescribed, dispenses from the right branch’s stock, and every movement is on the ledger.",
    slip: (
      <>
        <SlipHead label="Dispense · Main branch" meta="Pharmacist" />
        <dl className="m-0 mt-1">
          <Row k="Guggulu" v={<span className="tabular-nums">120 tab · stock 480 → 360</span>} />
          <Row k="Kashaya" v={<span className="tabular-nums">2 bottles · stock 14 → 12</span>} />
          <Row k="Taila" v={<span className="tabular-nums">1 bottle · stock 9 → 8</span>} />
          <Row k="Discount" v={<span className="tabular-nums">₹93.00 on the Guggulu (flat or %, per item)</span>} />
        </dl>
        <p className={`mt-5 ${mono} text-[11.5px] text-[var(--hp-muted)]`}>Pressed twice by mistake? It still dispenses once.</p>
      </>
    ),
  },
  {
    key: "billing",
    title: "Billing",
    line: "The doctor’s consultation fee and the medicines on one invoice, numbered per financial year, paid the way the patient prefers.",
    slip: (
      <>
        <SlipHead label="INV/2026-27/00142" meta="Paid · UPI" />
        <dl className="m-0 mt-1">
          <Row k="Consultation" v={<span className="tabular-nums">₹500.00 · Dr. Iyer</span>} />
          <Row k="Medicines" v={<span className="tabular-nums">₹1,860.00</span>} />
          <Row k="Discount" v={<span className="tabular-nums">− ₹93.00</span>} />
        </dl>
        <div className="mt-3 flex items-baseline justify-between border-t border-[var(--hp-ink)]/70 pt-3">
          <span className={`${mono} text-[11.5px] uppercase tracking-[0.12em] text-[var(--hp-muted)]`}>Total</span>
          <span className={`${serif} text-[30px] leading-none tabular-nums text-[var(--hp-ink)]`}>₹2,267.00</span>
        </div>
      </>
    ),
  },
];

export function WorkflowExplorer() {
  const [index, setIndex] = useState(0);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const base = useId();

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const next: Record<string, number> = {
      ArrowDown: 1,
      ArrowRight: 1,
      ArrowUp: -1,
      ArrowLeft: -1,
    };
    let to: number | null = null;
    if (e.key in next) to = (index + next[e.key] + STAGES.length) % STAGES.length;
    if (e.key === "Home") to = 0;
    if (e.key === "End") to = STAGES.length - 1;
    if (to === null) return;
    e.preventDefault();
    setIndex(to);
    tabs.current[to]?.focus();
  };

  const stage = STAGES[index];
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <div role="tablist" aria-orientation="vertical" aria-label="A day at the clinic" onKeyDown={onKey} className="border-t border-[var(--hp-line)]">
        {STAGES.map((s, i) => {
          const on = i === index;
          return (
            <button
              key={s.key}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              role="tab"
              id={`${base}-tab-${s.key}`}
              aria-selected={on}
              aria-controls={`${base}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => setIndex(i)}
              className={`group relative block w-full border-b border-[var(--hp-line)] py-5 pl-6 pr-2 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--hp-accent-ink)] ${
                on ? "bg-[var(--hp-paper-2)]/60" : "hover:bg-[var(--hp-paper-2)]/35"
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute left-0 top-0 h-full w-[3px] transition-colors ${on ? "bg-[var(--hp-accent)]" : "bg-transparent"}`}
              />
              <span className="grid grid-cols-[auto_1fr] items-baseline gap-x-4">
                <span className={`${mono} text-[11.5px] tabular-nums text-[var(--hp-muted)]`}>{String(i + 1).padStart(2, "0")}</span>
                <span className={`${serif} text-[22px] leading-tight ${on ? "text-[var(--hp-ink)]" : "text-[var(--hp-ink)]/55 group-hover:text-[var(--hp-ink)]/80"}`}>
                  {s.title}
                </span>
                <span
                  className={`col-start-2 mt-1.5 text-[14.5px] leading-relaxed text-[var(--hp-muted)] ${on ? "block" : "hidden sm:block"}`}
                >
                  {s.line}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${base}-panel`}
        aria-labelledby={`${base}-tab-${stage.key}`}
        className="relative self-start lg:sticky lg:top-24"
      >
        <div
          key={stage.key}
          className="hp-slip-in rounded-[3px] border border-[var(--hp-line)] bg-[var(--hp-slip)] p-6 shadow-[0_1px_0_rgba(18,36,29,0.04),0_28px_50px_-30px_rgba(18,36,29,0.35)] sm:p-8"
        >
          {stage.slip}
        </div>
        <p className={`mt-3 ${mono} text-[11px] uppercase tracking-[0.12em] text-[var(--hp-muted)]`}>Example data · real fields from the app</p>
      </div>
    </div>
  );
}
