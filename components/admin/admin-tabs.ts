import { Activity, BadgeCheck, BarChart3, TrendingUp, Bot, Compass, Crown, FileCheck2, Grid3x3, LayoutDashboard, MessageSquare, Route, ShieldCheck, Timer, UserPlus, Users, UsersRound, type LucideIcon } from "lucide-react";

// Every admin page, grouped as the tab bar shows them. The quick-jump box
// (⌘K) also offers the sub-pages.

export type AdminTab = { href: string; label: string; Icon: LucideIcon; exact?: boolean; keywords?: string };

export const ADMIN_GROUPS: { label: string; tabs: AdminTab[] }[] = [
  {
    label: "At a glance",
    tabs: [
      { href: "/admin", label: "Overview", Icon: LayoutDashboard, exact: true, keywords: "home dashboard users active" },
      { href: "/admin/progress", label: "Progress", Icon: TrendingUp, keywords: "how is it going trends growth week pulse" },
      { href: "/admin/activity", label: "Activity", Icon: Activity, keywords: "who active usage people what used practice hub timeline" },
    ],
  },
  {
    label: "Inbox",
    tabs: [
      { href: "/admin/content", label: "Moderation", Icon: ShieldCheck, keywords: "approve approval posts resources articles comments hide delete" },
      { href: "/admin/feedback", label: "Feedback", Icon: MessageSquare },
    ],
  },
  {
    label: "People",
    tabs: [
      { href: "/admin/users", label: "Users", Icon: Users, keywords: "accounts ban mute guests trust" },
      { href: "/admin/pro", label: "Pro", Icon: Crown, keywords: "subscription entitlements give pro" },
      { href: "/admin/signups", label: "Sign-ups", Icon: UserPlus, keywords: "stripe trial pay" },
      { href: "/admin/ambassadors", label: "Ambassadors", Icon: BadgeCheck, keywords: "codes referral school badge letter" },
      { href: "/admin/system", label: "System", Icon: UsersRound, keywords: "squads" },
    ],
  },
  {
    label: "Product",
    tabs: [
      { href: "/admin/bro", label: "Bro", Icon: Bot, keywords: "diplomabro chat flags cost" },
      { href: "/admin/reviews", label: "Reviews", Icon: FileCheck2, keywords: "coursework ia ee tok" },
      { href: "/admin/practice", label: "Practice", Icon: BarChart3, keywords: "questions sets marking" },
      { href: "/admin/hub", label: "Hub", Icon: Compass, keywords: "deadlines timer" },
    ],
  },
  {
    label: "Games",
    tabs: [
      { href: "/admin/forty-five", label: "Forty-Five", Icon: Grid3x3, keywords: "puzzle schedule drafts" },
      { href: "/admin/deadline", label: "Deadline", Icon: Timer, keywords: "party game prompts answers" },
    ],
  },
  { label: "Plans", tabs: [{ href: "/admin/roadmap", label: "Roadmap", Icon: Route }] },
];

/** Every tab in sidebar order: [ and ] step through these. */
export const ADMIN_TABS: AdminTab[] = ADMIN_GROUPS.flatMap((g) => g.tabs);

/** Sub-pages that only the quick-jump box lists. */
export const ADMIN_SUBPAGES: AdminTab[] = [
  { href: "/admin/waitlist", label: "Waitlist", Icon: UserPlus, keywords: "notify" },
  { href: "/admin/deadline/review", label: "Deadline · Answers to check", Icon: Timer, keywords: "rejects misses" },
  { href: "/admin/deadline/reports", label: "Deadline · Reported chat", Icon: Timer },
  { href: "/admin/deadline/prompts", label: "Deadline · Prompts", Icon: Timer, keywords: "bank edit" },
  { href: "/admin/forty-five/puzzles", label: "Forty-Five · Puzzles", Icon: Grid3x3, keywords: "drafts approve schedule" },
];
