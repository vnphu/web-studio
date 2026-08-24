import { notFound } from "next/navigation";
import { getRecipe } from "@/lib/recipes";
import { getJob, getSubject } from "@/lib/store";
import { ttsEngineTag } from "@/lib/tts";
import { SpendPanel } from "./SpendPanel";
import { Studio } from "./Studio";

export const dynamic = "force-dynamic";

export default async function JobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job) notFound();

  const subject = await getSubject(job.subjectId);
  if (!subject) notFound();

  const recipe = getRecipe(job.recipeId);

  return (
    <Studio
      initialJob={job}
      subject={subject}
      recipeName={recipe?.name ?? job.recipeId}
      pace={recipe?.pace ?? 1}
      // Trình duyệt không đọc được biến môi trường, nên chuỗi động cơ đọc phải
      // đi từ máy chủ xuống — nếu không, cảnh báo "giọng đã cũ" sẽ so sai.
      ttsEngine={ttsEngineTag()}
      spendPanel={<SpendPanel job={job} />}
    />
  );
}
