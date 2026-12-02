"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api, resolveMediaUrl } from "@/lib/api";
import { Spinner } from "@/components/ui";
import { ProductTour } from "@/components/ProductTour";
import { ToastProvider } from "@/components/toast";
import { fmtDate } from "@/lib/types";
import { useBranding } from "@/lib/useBranding";
import { applyBrandColor } from "@/lib/brandColor";
import {
  BellIcon,
  BriefcaseIcon,
  BuildingIcon,
  CalendarIcon,
  FileTextIcon,
  HelpCircleIcon,
  KanbanIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MenuIcon,
  MessageCircleIcon,
  NewspaperIcon,
  SearchIcon,
  SettingsIcon,
  SidebarToggleIcon,
  SparklesIcon,
  TrendingUpIcon,
  UserIcon,
  UsersIcon,
  XIcon,
  ZapIcon,
} from "@/components/icons";

interface Notification {
  id: string;
  title: string;
  body?: string | null;
  isRead: boolean;
  createdAt: string;
  meta?: { leadId?: string } | null;
}

const NAV_SECTIONS = [
  {
    title: "Core Operations", summary: "Handle daily sales work, property inventory, partnerships, and appointments.",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboardIcon, iconColor: "text-blue-700", description: "Review key metrics for leads, properties, and follow-ups. Ask the AI Agent a question or open a quick action from the dashboard.", roles: null },
      { href: "/how-to-use", label: "How to Use", icon: HelpCircleIcon, iconColor: "text-sky-700", description: "Read the CRM guide for step-by-step instructions on the workflows available in your workspace.", roles: null },
      { href: "/leads", label: "CRM pipeline", icon: UsersIcon, iconColor: "text-violet-700", description: "Search and filter enquiries. Open a lead to review contact details, update the stage, manage follow-ups, match properties, or review the conversation.", roles: ["SALES_MANAGER", "SALES_EXECUTIVE", "PARTNER_USER"] },
      { href: "/operations", label: "Revenue Command Centre", icon: ZapIcon, iconColor: "text-amber-700", description: "Review overdue actions and manage sales tasks, offers, and negotiations in the Revenue Command Centre.", roles: ["SALES_MANAGER", "SALES_EXECUTIVE"] },
      { href: "/properties", label: "Properties Inventory", icon: BuildingIcon, iconColor: "text-teal-700", description: "Browse sales and rentals, filter by availability, and search by project or unit. Open a listing for details and sharing. Property editors can add, edit, and import listings.", roles: null },
      { href: "/partners", label: "Partner Network", icon: BriefcaseIcon, iconColor: "text-fuchsia-700", description: "Review partner companies and leads shared across the partner network. Open a shared lead to track its progress.", roles: ["SALES_MANAGER", "SALES_EXECUTIVE", "PARTNER_USER"] },
      { href: "/site-visits", label: "Site Visits & Appts", icon: CalendarIcon, iconColor: "text-rose-700", description: "Schedule, assign, and track property viewings and appointments. Record the outcome after a visit.", roles: ["SALES_MANAGER", "SALES_EXECUTIVE"] },
      { href: "/agency", label: "Agency Operations", icon: BriefcaseIcon, iconColor: "text-indigo-700", description: "Manage branches, owners, transactions, collections, commissions, and related documents.", roles: ["SALES_MANAGER"] },
    ],
  },
  {
    title: "AI & Channels", summary: "Use AI tools, set up growth workflows, and review WhatsApp activity.",
    items: [
      { href: "/ai-agent", label: "AI Operating Agent", icon: SparklesIcon, iconColor: "text-violet-700", description: "Ask a question or generate a pitch, investment proposal, price estimate, or preliminary agreement draft. Managers can review usage and cost.", roles: ["SALES_MANAGER", "SALES_EXECUTIVE", "PROPERTY_STAFF"] },
      { href: "/growth", label: "Growth Intelligence", icon: ZapIcon, iconColor: "text-cyan-700", description: "Review growth activity, run AI call analysis, and create access links for buyer and owner portals.", roles: ["SALES_MANAGER", "SALES_EXECUTIVE"] },
      { href: "/whatsapp-log", label: "WhatsApp Log", icon: MessageCircleIcon, iconColor: "text-green-700", description: "Review WhatsApp sends, recipients, and message status. Open a lead to see its conversation history.", roles: ["SALES_MANAGER", "SALES_EXECUTIVE"] },
    ],
  },
  {
    title: "Insights", summary: "Review pipeline movement, team performance, and marketing results.",
    items: [
      { href: "/pipeline", label: "Pipeline Board", icon: KanbanIcon, iconColor: "text-blue-700", description: "See leads grouped by stage. Move a lead to the next stage and review any prompted details, such as a site-visit time.", roles: ["SALES_MANAGER", "SALES_EXECUTIVE"] },
      { href: "/reports", label: "Reports", icon: TrendingUpIcon, iconColor: "text-emerald-700", description: "Use date filters to review leads, conversions, staff activity, partner performance, and property engagement.", roles: ["SALES_MANAGER"] },
      { href: "/marketing", label: "AI Marketing Studio", icon: TrendingUpIcon, iconColor: "text-pink-700", description: "Review campaign attribution, spend, and results. Create and manage AI-assisted marketing content.", roles: ["SALES_MANAGER"] },
    ],
  },
  {
    title: "Administration", summary: "Manage workspace access, audit history, integrations, and preferences.",
    items: [
      { href: "/users", label: "Users", icon: UserIcon, iconColor: "text-indigo-700", description: "Create and manage user accounts, assign roles, and control who can access the workspace.", roles: [] },
      { href: "/audit-log", label: "Audit Log", icon: FileTextIcon, iconColor: "text-teal-700", description: "Review recorded workspace changes and see who made them and when.", roles: [] },
      { href: "/settings", label: "Settings", icon: SettingsIcon, iconColor: "text-slate-700", description: "Manage workspace preferences, WhatsApp templates, and automations. Branding and integration options depend on your role.", roles: ["SALES_MANAGER"] },
    ],
  },
] as const;

const DEFAULT_SIDEBAR_LOGO = "/branding/proppilot-logo-sidebar-transparent.png";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout, hasRole } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed,setSidebarCollapsed]=useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [searchValue, setSearchValue] = useState("");
  const branding = useBranding();
  const trimmedSearch = searchValue.trim();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    document.title = `${branding.appName} CRM`;
    applyBrandColor(branding.primaryColor);
    return () => applyBrandColor(null);
  }, [branding.appName, branding.primaryColor]);

  useEffect(() => {
    if (!user) return;
    const load = () =>
      api
        .get<{ data: Notification[]; unread: number }>("/notifications")
        .then((res) => { setNotifications(res.data); setUnread(res.unread); })
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [user]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNotifOpen(false); setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(()=>{setSidebarCollapsed(localStorage.getItem("crm-sidebar-collapsed")==="true")},[]);
  function toggleSidebar(){setSidebarCollapsed(value=>{const next=!value;localStorage.setItem("crm-sidebar-collapsed",String(next));return next})}

  if (loading || !user) return <Spinner />;

  const visibleSections = NAV_SECTIONS
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => item.roles === null || hasRole(...(item.roles as unknown as Parameters<typeof hasRole>))),
    }))
    .filter((section) => section.items.length > 0);
  const visibleItems = visibleSections.flatMap((section) => section.items);
  const relatedTourScreens = [
    ...(hasRole("PROPERTY_STAFF", "SALES_MANAGER") ? [{
      href: "/properties/new",
      label: "Add Property",
      icon: BuildingIcon,
      iconColor: "text-teal-700",
      description: "Create a property listing with type-specific inventory details, pricing, availability, and media. Open a saved property to edit or share it.",
    }] : []),
    ...(hasRole("SALES_MANAGER") ? [{
      href: "/blog-admin",
      label: "Blog Management",
      icon: NewspaperIcon,
      iconColor: "text-indigo-700",
      description: "Draft, edit, and publish articles for the public Insights & Guides site.",
    }] : []),
  ];
  const tourSections = relatedTourScreens.length ? [...visibleSections, {
    title: "Related screens",
    summary: "Open listing creation and publishing tools available to your role.",
    items: relatedTourScreens,
  }] : visibleSections;

  async function markAllRead() {
    await api.post("/notifications/read-all").catch(() => {});
    setUnread(0);
    setNotifications((n) => n.map((x) => ({ ...x, isRead: true })));
  }

  async function openNotification(n: Notification) {
    setNotifOpen(false);
    if (!n.isRead) {
      await api.post(`/notifications/${n.id}/read`).catch(() => {});
      setUnread((u) => Math.max(0, u - 1));
      setNotifications((list) => list.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
    }
    if (n.meta?.leadId) router.push(`/leads/${n.meta.leadId}`);
  }

  return (
    <ToastProvider>
    <div className="flex min-h-screen bg-[#f5f7fc]">
      <a href="#crm-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-indigo-800 focus:shadow-pop">
        Skip to content
      </a>
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 transform flex-col overflow-hidden border-r border-slate-200 bg-gradient-to-b from-white to-indigo-50/60 shadow-pop transition-[width,transform,visibility] duration-200 lg:visible lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 lg:shadow-none ${sidebarCollapsed ? "lg:w-[72px]" : "lg:w-64"} ${menuOpen ? "visible translate-x-0" : "invisible -translate-x-full"}`}
      >
        <div className="flex h-[72px] shrink-0 items-center gap-2 border-b border-slate-200/70 bg-white px-3">
          <Link href="/dashboard" aria-label={`${branding.appName} dashboard`} onClick={() => setMenuOpen(false)} className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-700">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-sm font-semibold text-indigo-800 ${branding.logoUrl ? (sidebarCollapsed ? "hidden lg:flex" : "hidden") : ""}`}>
              {branding.appName.charAt(0).toUpperCase()}
            </span>
            {branding.logoUrl ? (
              <img
                src={resolveMediaUrl(branding.logoUrl)}
                alt=""
                className={`block h-12 w-full min-w-0 max-w-[11.5rem] object-contain object-center ${sidebarCollapsed ? "lg:hidden" : ""}`}
                onError={(event) => {
                  const image = event.currentTarget;
                  if (!image.src.endsWith(DEFAULT_SIDEBAR_LOGO)) image.src = DEFAULT_SIDEBAR_LOGO;
                }}
              />
            ) : (
              <span className={`truncate text-sm font-semibold text-slate-900 ${sidebarCollapsed ? "lg:hidden" : ""}`}>{branding.appName}</span>
            )}
          </Link>
          <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close navigation" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden">
            <XIcon className="h-5 w-5" />
          </button>
        </div>
        <nav id="crm-navigation" aria-label="Main navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {visibleSections.map((section) => (
            <div key={section.title}>
              <p className={`px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500 ${sidebarCollapsed?"lg:hidden":""}`}>{section.title}</p>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      aria-label={item.label}
                      title={sidebarCollapsed ? item.label : undefined}
                      onClick={() => setMenuOpen(false)}
                      className={`flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-700 ${sidebarCollapsed?"lg:justify-center lg:px-2":""} ${
                        active
                          ? "bg-brand-100 font-semibold text-brand-800"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <item.icon className={`h-[18px] w-[18px] shrink-0 ${item.iconColor}`} />
                      <span className={sidebarCollapsed?"lg:hidden":""}>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="grid shrink-0 gap-2 border-t border-slate-200/70 bg-white/80 p-3">
          <ProductTour
            workspaceSections={tourSections}
            sidebarCollapsed={sidebarCollapsed}
            onNavigate={() => setMenuOpen(false)}
          />
          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-controls="crm-navigation"
            aria-expanded={!sidebarCollapsed}
            className={`hidden h-10 w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 shadow-sm transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 lg:flex ${sidebarCollapsed ? "justify-center" : "px-3"}`}
          >
            <SidebarToggleIcon collapsed={sidebarCollapsed} className="h-[18px] w-[18px] shrink-0 text-indigo-700" />
            {!sidebarCollapsed && "Collapse sidebar"}
          </button>
        </div>
      </aside>
      {menuOpen && <div className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" onClick={() => setMenuOpen(false)} />}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-8">
          <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open navigation" aria-expanded={menuOpen} aria-controls="crm-navigation">
            <MenuIcon className="h-5 w-5" />
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!trimmedSearch) return;
              router.push(`/leads?q=${encodeURIComponent(trimmedSearch)}`);
              setSearchValue("");
            }}
            className="flex max-w-lg flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-500 transition focus-within:border-brand-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-500/10"
          >
            <SearchIcon className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              aria-label="Search leads"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Search leads…"
              className="w-full bg-transparent text-slate-700 outline-none placeholder:text-slate-400"
            />
            <button type="submit" className="sr-only" disabled={!trimmedSearch}>Search</button>
          </form>
          <div className="hidden items-center gap-1.5 text-sm text-slate-500 xl:flex">
            <CalendarIcon className="h-4 w-4" />
            {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </div>
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <button
                className="relative rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen(!notifOpen)}
              >
                <BellIcon className="h-5 w-5" />
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                    {unread}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="animate-pop-in fixed left-4 right-4 top-16 z-30 max-h-96 w-auto overflow-y-auto rounded-xl border border-slate-200/80 bg-white shadow-pop sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                    <span className="text-sm font-semibold">Notifications</span>
                    {unread > 0 && (
                      <button className="text-xs text-brand-600 hover:underline" onClick={markAllRead}>Mark all read</button>
                    )}
                  </div>
                  {notifications.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">No notifications yet</p>}
                  {notifications.map((n) => (
                    <button
                      key={n.id}
                      className={`block w-full px-4 py-2.5 text-left text-sm hover:bg-slate-50 ${n.isRead ? "text-slate-500" : "font-medium text-slate-800"}`}
                      onClick={() => openNotification(n)}
                    >
                      <span className="block">{n.title}</span>
                      <span className="text-xs text-slate-400">{fmtDate(n.createdAt, true)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2.5 border-l border-slate-200 pl-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800">
                {user.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
              </div>
              <div className="hidden text-right sm:block">
                <div className="text-sm font-medium leading-tight">{user.name}</div>
                <div className="text-[11px] font-medium capitalize text-brand-600">{user.role.replaceAll("_", " ").toLowerCase()}</div>
              </div>
            </div>
            <button onClick={logout} title="Logout" className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50">
              <LogOutIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>
        <main id="crm-main" tabIndex={-1} className="crm-workspace min-w-0 flex-1 px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1600px] animate-page-in">{children}</div>
        </main>
      </div>
    </div>
    <nav className="fixed inset-x-3 bottom-3 z-30 flex items-center justify-around rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-pop backdrop-blur-xl lg:hidden">
      {visibleItems.filter((item) => ["/dashboard", "/leads", "/properties", "/operations"].includes(item.href)).map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`flex min-w-16 flex-col items-center gap-0.5 rounded-xl px-2 py-2 text-[10px] font-medium transition ${active ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:bg-slate-50"}`}><item.icon className={`h-4 w-4 ${item.iconColor}`} /><span>{item.label.split(" ")[0]}</span></Link>;
      })}
    </nav>
    </ToastProvider>
  );
}
