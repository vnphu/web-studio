import { NextResponse } from "next/server";
import { getRecipe, guardMotionForResolution } from "@/lib/recipes";
import { getSubject, listJobs, newId, nowIso, saveJob } from "@/lib/store";
import { JobSchema } from "@/lib/types";

export async function GET() {
  return NextResponse.json(await listJobs());
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    subjectId?: string;
    recipeId?: string;
    hookId?: string;
    title?: string;
  };

  const subject = body.subjectId ? await getSubject(body.subjectId) : null;
  if (!subject)
    return NextResponse.json({ error: "Chưa chọn hồ sơ." }, { status: 400 });

  const recipe = getRecipe(body.recipeId ?? "");
  if (!recipe)
    return NextResponse.json({ error: "Chưa chọn công thức." }, { status: 400 });

  const hookId = body.hookId || recipe.hooks[0].id;
  const scenes = guardMotionForResolution(
    recipe.build(subject, hookId),
    subject.media,
    recipe.width,
    recipe.height,
  );

  const job = JobSchema.parse({
    id: newId("bd"),
    title: body.title?.trim() || `${recipe.name} — ${subject.name}`,
    subjectId: subject.id,
    recipeId: recipe.id,
    stage: "kich-ban",
    storyboard: {
      fps: recipe.fps,
      width: recipe.width,
      height: recipe.height,
      subtitles: true,
      scenes,
    },
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });

  return NextResponse.json(await saveJob(job));
}
