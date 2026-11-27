import { BookOpen, House, Route, Settings, Sparkles, Sun, Users } from "lucide-react";
import type { NavIconName } from "@/lib/navigation";

const ICONS = {
  today: Sun,
  indoors: House,
  journeys: Route,
  community: Users,
  copilot: Sparkles,
  methodology: BookOpen,
  settings: Settings,
} as const satisfies Record<NavIconName, unknown>;

export function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  const Icon = ICONS[name];
  return <Icon aria-hidden="true" className={className} strokeWidth={1.75} />;
}
