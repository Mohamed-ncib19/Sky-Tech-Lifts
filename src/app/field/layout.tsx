import { requireArea } from "@/modules/identity/session";
import { FieldOffline } from "@/ui/field-offline";
import { Shell } from "@/ui/shell";

export default async function FieldLayout({ children }: LayoutProps<"/field">) {
  const session = await requireArea("field");
  return (
    <Shell area="field" session={session}>
      <FieldOffline />
      {children}
    </Shell>
  );
}
