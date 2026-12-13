import {
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FlaskConical,
  Globe2,
  LayoutDashboard,
  LifeBuoy,
  Palette,
  Radio,
  ScrollText,
  ServerCog,
  Settings,
} from "lucide-react";

/** Permissions that open the Organization page (any one is enough). */
export const ORG_PAGE_PERMS = ["users.view", "groups.view", "roles.manage", "audit.view"];

/**
 * `perm`: a permission in the active org, or "super" for super administrators only.
 * `anyPerm`: visible when the user holds at least one of these. Super administrators see everything.
 */
export type NavItem = { label: string; href: string; icon: React.ElementType; badge?: string; perm?: string; anyPerm?: string[] };

export function canSee(it: Pick<NavItem, "perm" | "anyPerm">, s: { isSuperAdmin: boolean; permissions: string[] }) {
  if (s.isSuperAdmin) return true;
  if (it.perm === "super") return false;
  if (it.perm && !s.permissions.includes(it.perm)) return false;
  if (it.anyPerm && !it.anyPerm.some((p) => s.permissions.includes(p))) return false;
  return true;
}

export const navGroups: { title: string; items: NavItem[] }[] = [
  {
    title: "Learn",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "My Courses", href: "/courses", icon: BookOpen },
      { label: "Live Classes", href: "/live-classes", icon: Radio, badge: "Live" },
      { label: "Labs", href: "/labs", icon: FlaskConical },
    ],
  },
  {
    title: "Progress",
    items: [
      { label: "Assessments", href: "/assessments", icon: ClipboardCheck },
      { label: "Certificates", href: "/certificates", icon: Award },
      { label: "Schedule", href: "/schedule", icon: CalendarDays },
    ],
  },
  {
    title: "Platform",
    items: [
      { label: "Organization", href: "/organization", icon: Building2, anyPerm: ORG_PAGE_PERMS },
      { label: "Logs", href: "/logs", icon: ScrollText, perm: "audit.view" },
      { label: "Portal Settings", href: "/portal-settings", icon: Globe2, perm: "super" },
      { label: "Global Settings", href: "/global-settings", icon: ServerCog, perm: "super" },
      { label: "LMS Settings", href: "/lms-settings", icon: Palette, perm: "org.settings" },
    ],
  },
  {
    title: "Account",
    items: [
      { label: "Settings", href: "/settings", icon: Settings },
      { label: "Help & Support", href: "/help", icon: LifeBuoy },
    ],
  },
];

export const allNavItems = navGroups.flatMap((g) => g.items);
