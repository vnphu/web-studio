import { notFound } from "next/navigation";
import { getSubject } from "@/lib/store";
import { SubjectEditor } from "./SubjectEditor";

export const dynamic = "force-dynamic";

export default async function SubjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const subject = await getSubject(id);
  if (!subject) notFound();
  return <SubjectEditor initial={subject} />;
}
