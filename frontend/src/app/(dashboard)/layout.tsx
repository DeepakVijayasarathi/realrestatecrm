"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api, resolveMediaUrl } from "@/lib/api";
import { Spinner } from "@/components/ui";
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
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  TrendingUpIcon,
  UserIcon,
  UsersIcon,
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
    title: "Core Operations",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboardIcon, roles: null },
      { href: "/how-to-use", label: "How to Use", icon: HelpCircleIcon, roles: null },
      { href: "/leads", label: "CRM pipeline", icon: UsersIcon, roles: ["SALES_MANAGER", "SALES_EXECUTIVE", "PARTNER_USER"] },
      { href: "/operations", label: "Revenue Command Centre", icon: ZapIcon, roles: ["SALES_MANAGER", "SALES_EXECUTIVE"] },
      { href: "/properties", label: "Properties Inventory", icon: BuildingIcon, roles: null },
      { href: "/partners", label: "Partner Network", icon: BriefcaseIcon, roles: ["SALES_MANAGER", "SALES_EXECUTIVE", "PARTNER_USER"] },
      { href: "/site-visits", label: "Site Visits & Appts", icon: CalendarIcon, roles: ["SALES_MANAGER", "SALES_EXECUTIVE"] },
      { href: "/agency", label: "Agency Operations", icon: BriefcaseIcon, roles: ["SALES_MANAGER"] },
    ],
  },
  {
    title: "AI & Channels",
    items: [
      { href: "/ai-agent", label: "AI Operating Agent", icon: SparklesIcon, roles: ["SALES_MANAGER", "SALES_EXECUTIVE", "PROPERTY_STAFF"] },
      { href: "/growth", label: "Growth Intelligence", icon: ZapIcon, roles: ["SALES_MANAGER", "SALES_EXECUTIVE"] },
      { href: "/whatsapp-log", label: "WhatsApp Log", icon: MessageCircleIcon, roles: ["SALES_MANAGER", "SALES_EXECUTIVE"] },
    ],
  },
  {
    title: "Insights",
    items: [
      { href: "/pipeline", label: "Pipeline Board", icon: KanbanIcon, roles: ["SALES_MANAGER", "SALES_EXECUTIVE"] },
      { href: "/reports", label: "Reports", icon: TrendingUpIcon, roles: ["SALES_MANAGER"] },
      { href: "/marketing", label: "AI Marketing Studio", icon: TrendingUpIcon, roles: ["SALES_MANAGER"] },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/users", label: "Users", icon: UserIcon, roles: [] },
      { href: "/audit-log", label: "Audit Log", icon: FileTextIcon, roles: [] },
      { href: "/settings", label: "Settings", icon: SettingsIcon, roles: ["SALES_MANAGER"] },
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
    <div className="flex min-h-screen bg-[#f4f6f9]">
      {/* Sidebar */}
      <aside
        className={`sidebar-premium fixed inset-y-0 left-0 z-40 flex w-[272px] transform flex-col overflow-hidden bg-[#07101f] shadow-2xl shadow-slate-950/30 transition-all duration-300 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${sidebarCollapsed?"lg:w-[88px]":"lg:w-[272px]"} ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className={`relative flex h-[82px] items-center border-b border-white/[0.08] transition-all ${sidebarCollapsed?"lg:p-2":"p-3"}`}>
          {branding.logoUrl ? (
            // The logo image already carries the name/tagline as artwork — showing our
            // own text next to it would just duplicate (and likely clash with) that.
            // Most logos are exported on a solid white background rather than
            // transparent, which looks like a stray box floating on this dark sidebar —
            // wrapping it in its own white card makes that read as an intentional badge.
            <div className={`relative flex h-[58px] w-full items-center overflow-hidden rounded-2xl border border-white/80 bg-gradient-to-br from-white via-slate-50 to-blue-50 shadow-lg shadow-black/25 ring-1 ring-slate-950/10 ${sidebarCollapsed?"lg:px-1":"px-3"}`}>
              <div className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full bg-orange-300/20 blur-2xl"/>
              <img
                src={resolveMediaUrl(branding.logoUrl)}
                alt={`${branding.appName} logo`}
                className={`relative h-12 object-contain object-left transition-all ${sidebarCollapsed?"lg:w-[205px] lg:max-w-none":"w-full"}`}
                onError={(event) => {
                  const image = event.currentTarget;
                  if (!image.src.endsWith(DEFAULT_SIDEBAR_LOGO)) image.src = DEFAULT_SIDEBAR_LOGO;
                }}
              />
            </div>
          ) : (
            <>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 font-bold text-white shadow-lg shadow-brand-900/50 ring-1 ring-white/20">
                {branding.appName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="truncate font-semibold tracking-tight text-white">{branding.appName}</div>
                <div className="truncate text-[10px] font-medium uppercase tracking-[0.18em] text-gold-400">{branding.tagline}</div>
              </div>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={toggleSidebar}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!sidebarCollapsed}
          className="absolute right-3 top-[92px] z-20 hidden h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-slate-800 text-lg font-semibold text-white shadow-lg transition hover:bg-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-400 lg:flex"
        >
          {sidebarCollapsed ? "›" : "‹"}
        </button>
        <div className={`mx-3 mt-2.5 rounded-xl border border-white/[0.08] bg-gradient-to-r from-white/[0.06] to-white/[0.025] px-3 py-2.5 ${sidebarCollapsed?"lg:hidden":""}`}><div className="flex items-center justify-between"><div><div className="text-[9px] font-bold uppercase tracking-[.18em] text-slate-500">Active workspace</div><div className="mt-0.5 text-[13px] font-semibold text-slate-200">Agency command centre</div></div><span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-40"/><span className="relative inline-flex h-3 w-3 rounded-full border-2 border-slate-900 bg-emerald-400"/></span></div></div>
        <nav className="flex-1 space-y-3 overflow-y-auto px-3 pb-2 pt-3">
          {visibleSections.map((section) => (
            <div key={section.title}>
              <p className={`px-3 pb-1 pt-1 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-500 ${sidebarCollapsed?"lg:hidden":""}`}>{section.title}</p>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={sidebarCollapsed?item.label:undefined}
                      onClick={() => setMenuOpen(false)}
                      className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all duration-200 ${sidebarCollapsed?"lg:justify-center lg:px-2":""} ${
                        active
                          ? "bg-gradient-to-r from-brand-600 via-brand-600 to-brand-500/90 text-white shadow-lg shadow-brand-950/30 ring-1 ring-white/15"
                          : "text-slate-400 hover:bg-white/[0.07] hover:text-white"
                      }`}
                    >
                      {active && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gold-300 shadow-[0_0_8px_rgb(242_217_160/.6)]" />}
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${active?"bg-white/15":"bg-white/[0.025] group-hover:bg-white/[0.06]"}`}><item.icon className={`h-4 w-4 transition ${active ? "text-white" : "text-slate-500 group-hover:text-slate-300"}`} /></span>
                      <span className={sidebarCollapsed?"lg:hidden":""}>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className={`border-t border-white/10 p-4 text-[11px] text-slate-500 ${sidebarCollapsed ? "lg:hidden" : ""}`}>
          © {new Date().getFullYear()} {branding.appName}
        </div>
      </aside>
      {menuOpen && <div className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" onClick={() => setMenuOpen(false)} />}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between gap-3 border-b border-white/70 bg-white/85 px-4 shadow-[0_1px_12px_rgb(15_23_42/.04)] backdrop-blur-2xl lg:px-7">
          <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMenuOpen(true)}>
            <MenuIcon className="h-5 w-5" />
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!trimmedSearch) return;
              router.push(`/leads?q=${encodeURIComponent(trimmedSearch)}`);
              setSearchValue("");
            }}
            className="flex max-w-lg flex-1 items-center gap-2 rounded-2xl border border-slate-200/80 bg-slate-100/70 px-4 py-2.5 text-sm text-slate-500 shadow-inner shadow-slate-900/[0.02] transition focus-within:border-brand-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-500/10"
          >
            <SearchIcon className="h-4 w-4 shrink-0 text-slate-400" />
            <input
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
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-xs font-semibold text-white shadow-sm">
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
        <main className="app-surface relative flex-1 overflow-hidden p-4 pb-24 lg:p-8 lg:pb-8"><div className="relative z-[1] mx-auto w-full max-w-[1680px] animate-page-in">{children}</div></main>
      </div>
    </div>
    <nav className="fixed inset-x-3 bottom-3 z-30 flex items-center justify-around rounded-2xl border border-white/10 bg-slate-950/95 p-1.5 shadow-pop backdrop-blur-xl lg:hidden">
      {visibleItems.filter((item) => ["/dashboard", "/leads", "/properties", "/operations"].includes(item.href)).map((item) => {
        const active = pathname.startsWith(item.href);
        return <Link key={item.href} href={item.href} className={`flex min-w-16 flex-col items-center gap-0.5 rounded-xl px-2 py-2 text-[10px] font-medium transition ${active ? "bg-brand-600 text-white" : "text-slate-400 hover:text-white"}`}><item.icon className="h-4 w-4"/><span>{item.label.split(" ")[0]}</span></Link>;
      })}
    </nav>
    </ToastProvider>
  );
}
