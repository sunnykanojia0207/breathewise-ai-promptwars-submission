import { AppShell } from "@/components/shell/app-shell";
import { DEFAULT_AREA_LABEL } from "@/lib/locale";

/**
 * The shell is a client component (it needs the pathname for active state), so
 * the clock is resolved here once per request and passed down — no hydration
 * mismatch and no `new Date()` inside a render that could drift.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const now = new Date().toISOString();
  return (
    <AppShell area={DEFAULT_AREA_LABEL} now={now}>
      {children}
    </AppShell>
  );
}
