import { redirect } from "next/navigation";
import { homePath, requireSession } from "@/server/auth/session";

export default async function RootPage() {
  const session = await requireSession();
  redirect(homePath(session.ctx));
}
