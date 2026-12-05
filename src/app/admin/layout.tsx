import { requireArea } from "@/modules/identity/session";
import { Shell } from "@/ui/shell";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const session = await requireArea("admin");
  return (
    <Shell area="admin" session={session}>
      {children}
    </Shell>
  );
}
