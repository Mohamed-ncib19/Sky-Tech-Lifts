import { requireArea } from "@/server/auth/session";
import { Shell } from "@/ui/shell";

export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  const session = await requireArea("portal");
  return (
    <Shell area="portal" session={session}>
      {children}
    </Shell>
  );
}
