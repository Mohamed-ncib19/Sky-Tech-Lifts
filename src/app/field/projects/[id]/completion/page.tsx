import { notFound } from "next/navigation";
import { getProjectCompletion } from "@/modules/completions";
import { requireArea } from "@/modules/identity/session";
import { AppError } from "@/server/errors";
import { CompletionView } from "@/ui/completion-view";
import { pageTitle } from "@/i18n/server";

export const generateMetadata = pageTitle("meta.completion");

export default async function FieldCompletionPage({ params }: PageProps<"/field/projects/[id]/completion">) {
  const session = await requireArea("field");
  const { id } = await params;
  const view = await getProjectCompletion(session.ctx, id).catch((error: unknown) => {
    if (error instanceof AppError) notFound();
    throw error;
  });
  return <CompletionView view={view} area="field" />;
}
