"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { BuildingIcon, CalendarIcon, LayoutDashboardIcon, SparklesIcon, UsersIcon, XIcon, type IconType } from "@/components/icons";
import { Button, Select } from "@/components/ui";

type WorkspaceTourSection = {
  title: string;
  summary: string;
  items: readonly {
    href: string;
    label: string;
    description: string;
    icon: IconType;
    iconColor: string;
  }[];
};

const OVERVIEW = {
  title: "Find your way around",
  href: "",
  description: "Use the sidebar to switch between screens. The top bar includes lead search, notifications, and your account controls.",
  icon: LayoutDashboardIcon,
  tone: "bg-indigo-100 text-indigo-800",
};

const PREVIEW_STEPS = [
  {
    title: "Track every enquiry",
    href: "/leads",
    description: "Assign incoming leads, see who needs a follow-up, and move opportunities through the sales pipeline.",
    icon: UsersIcon,
    tone: "bg-sky-100 text-sky-800",
  },
  {
    title: "Find available properties",
    href: "/properties",
    description: "Search sales and rentals by project, unit, or location. Check availability before sharing a listing with a customer.",
    icon: BuildingIcon,
    tone: "bg-teal-100 text-teal-800",
  },
  {
    title: "Coordinate site visits",
    href: "/site-visits",
    description: "Schedule viewings, record what happened, and keep track of the next step for each customer.",
    icon: CalendarIcon,
    tone: "bg-rose-100 text-rose-800",
  },
  {
    title: "Work with the AI Agent",
    href: "/ai-agent",
    description: "Ask a question from the dashboard, draft a WhatsApp pitch, or create an investment proposal for a property.",
    icon: SparklesIcon,
    tone: "bg-violet-100 text-violet-800",
  },
] as const;

export function ProductTour({
  workspaceSections,
  sidebarCollapsed = false,
  onNavigate,
}: {
  workspaceSections?: readonly WorkspaceTourSection[];
  sidebarCollapsed?: boolean;
  onNavigate?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const steps = workspaceSections
    ? [OVERVIEW, ...workspaceSections.flatMap((section) => section.items.map((item) => ({
        title: item.label,
        group: section.title,
        href: item.href,
        description: item.description,
        icon: item.icon,
        tone: `bg-indigo-50 ${item.iconColor}`,
      })))]
    : PREVIEW_STEPS;
  const current = Math.min(index, steps.length - 1);
  const { title, description, icon: Icon, tone, href } = steps[current];
  const group = "group" in steps[current] ? steps[current].group : null;
  const lastStep = current === steps.length - 1;

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        aria-label="Product tour"
        aria-haspopup="dialog"
        title={sidebarCollapsed ? "Product tour" : undefined}
        className={workspaceSections ? `w-full ${sidebarCollapsed ? "lg:!px-0" : ""}` : undefined}
        onClick={() => {
          setIndex(0);
          dialog.current?.showModal();
        }}
      >
        <LayoutDashboardIcon className="h-4 w-4 shrink-0 text-indigo-700" />
        <span className={sidebarCollapsed ? "lg:sr-only" : undefined}>Product tour</span>
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="product-tour-heading"
        className="m-auto max-h-[calc(100dvh-2rem)] w-11/12 max-w-lg overflow-y-auto rounded-[1.5rem] border border-indigo-100 bg-white p-0 text-slate-950 shadow-pop backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm motion-safe:open:animate-pop-in"
      >
        <div className="flex items-center justify-between gap-3 border-b border-indigo-100 bg-indigo-50/65 px-5 py-3 sm:px-6">
          <h2 id="product-tour-heading" className="text-sm font-semibold text-indigo-950">Product tour</h2>
          <button type="button" aria-label="Close product tour" onClick={() => dialog.current?.close()} className="grid h-9 w-9 place-items-center rounded-lg text-slate-700 hover:bg-indigo-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-700">
            <XIcon className="h-5 w-5" />
          </button>
        </div>
        {workspaceSections && (
          <div className="border-b border-slate-100 px-5 py-3 sm:px-6">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700" htmlFor="product-tour-jump">Jump to a screen</label>
            <Select id="product-tour-jump" value={href} onChange={(event) => setIndex(steps.findIndex((step) => step.href === event.target.value))}>
              <option value="">Menu overview</option>
              {workspaceSections.map((section) => (
                <optgroup key={section.title} label={section.title}>
                  {section.items.map((item) => <option key={item.href} value={item.href}>{item.label}</option>)}
                </optgroup>
              ))}
            </Select>
          </div>
        )}
        <div aria-live="polite" className="bg-gradient-to-b from-indigo-50/40 to-white px-5 pb-6 pt-5 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${tone}`}><Icon className="h-6 w-6" /></span>
            <span className="text-xs font-semibold tabular-nums text-slate-600">Step {current + 1} of {steps.length}</span>
          </div>
          {typeof group === "string" && <p className="mt-4 text-xs font-semibold text-indigo-700">{group}</p>}
          <h3 className={`${group ? "mt-1" : "mt-4"} text-xl font-semibold tracking-tight sm:text-2xl`}>{title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
          {workspaceSections && current === 0 && (
            <dl className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {workspaceSections.map((section) => (
                <div key={section.title} className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3">
                  <dt className="text-sm font-semibold text-indigo-950">{section.title}</dt>
                  <dd className="mt-1 text-xs leading-relaxed text-slate-600">{section.summary}</dd>
                </div>
              ))}
            </dl>
          )}
          {workspaceSections && href && (
            <Link
              href={href}
              onClick={() => {
                dialog.current?.close();
                onNavigate?.();
              }}
              className="mt-2 inline-flex min-h-9 items-center rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-sm font-semibold text-indigo-800 hover:bg-indigo-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-700"
            >
              Open {title}
            </Link>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-5 py-4 sm:px-6">
          <Button type="button" variant="secondary" disabled={current === 0} onClick={() => setIndex(current - 1)}>Back</Button>
          <Button type="button" onClick={() => lastStep ? dialog.current?.close() : setIndex(current + 1)}>
            {lastStep ? "Done" : "Next"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
