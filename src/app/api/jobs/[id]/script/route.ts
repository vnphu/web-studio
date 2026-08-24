import { NextResponse } from "next/server";
import { MissingApiKeyError, overBudgetScenes, writeScript } from "@/lib/claude";
import { getRecipe } from "@/lib/recipes";
import { getJob, getSubject, saveJob } from "@/lib/store";
import { retimeScenes } from "@/lib/timing";

type Ctx = { params: Promise<{ id: string }> };

/** Cổng 1 — Claude viết lại lời đọc trên bộ xương do công thức dựng ra. */
export async function POST(_req: Request, { params }: Ctx) {
  const { id } = await params;

  const job = await getJob(id);
  if (!job?.storyboard)
    return NextResponse.json(
      { error: "Không tìm thấy bản dựng." },
      { status: 404 },
    );

  const subject = await getSubject(job.subjectId);
  const recipe = getRecipe(job.recipeId);
  if (!subject || !recipe)
    return NextResponse.json(
      { error: "Hồ sơ hoặc công thức không còn tồn tại." },
      { status: 400 },
    );

  try {
    const { scenes, notes } = await writeScript(
      subject,
      recipe,
      job.storyboard.scenes,
    );

    const retimed = retimeScenes(scenes, job.storyboard.fps, recipe.pace);
    const over = overBudgetScenes(retimed, job.storyboard.fps);

    const saved = await saveJob({
      ...job,
      scriptSource: "claude",
      storyboard: { ...job.storyboard, scenes: retimed },
    });

    return NextResponse.json({ job: saved, notes, overBudget: over });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return NextResponse.json({ error: err.message }, { status: 428 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Không sinh được kịch bản.",
      },
      { status: 500 },
    );
  }
}
