import { requireArea } from "@/server/auth/session";
import { Shell } from "@/ui/shell";

export default async function FieldLayout({ children }: LayoutProps<"/field">) {
  const session = await requireArea("field");
  return (
    <Shell area="field" session={session}>
      {children}
    </Shell>
  );
}
