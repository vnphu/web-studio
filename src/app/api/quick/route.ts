import { NextResponse } from "next/server";
import { authorStoryboard } from "@/lib/author";
import { MissingApiKeyError } from "@/lib/claude";
import { genresForKind, getGenre } from "@/lib/genres";
import { guardMotionForResolution } from "@/lib/recipes";
import { getSubject, newId, nowIso, saveJob } from "@/lib/store";
import { JobSchema } from "@/lib/types";

/**
 * Một nút, ra video xem được.
 *
 * Từ bản này, kết cấu kịch bản do Claude viết chứ không do template quyết —
 * xem lý do trong src/lib/author.ts. Thể loại chỉ cung cấp LUẬT.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    subjectId?: string;
    genreId?: string;
  };

  const subject = body.subjectId ? await getSubject(body.subjectId) : null;
  if (!subject)
    return NextResponse.json({ error: "Chưa chọn hồ sơ." }, { status: 400 });

  const genre =
    getGenre(body.genreId ?? "") ?? genresForKind(subject.kind)[0];
  if (!genre)
    return NextResponse.json(
      { error: "Chưa có thể loại nào hợp loại hồ sơ này." },
      { status: 400 },
    );

  try {
    const { scenes, reasoning } = await authorStoryboard(subject, genre);

    // Ảnh nhỏ thì hạ chuyển động — luật này ở phía code, không giao cho mô hình.
    const guarded = guardMotionForResolution(
      scenes,
      subject.media,
      genre.width,
      genre.height,
    );

    const job = JobSchema.parse({
      id: newId("bd"),
      title: `${subject.name}${subject.parentName ? " — " + subject.parentName : ""}`,
      subjectId: subject.id,
      recipeId: genre.id,
      stage: "xuat-ban",
      approved: { "kich-ban": true, storyboard: true, "hinh-anh": true },
      scriptSource: "claude",
      storyboard: {
        fps: genre.fps,
        width: genre.width,
        height: genre.height,
        subtitles: true,
        scenes: guarded,
      },
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });

    return NextResponse.json({
      job: await saveJob(job),
      note: reasoning,
      recipe: genre.name,
    });
  } catch (err) {
    if (err instanceof MissingApiKeyError)
      return NextResponse.json({ error: err.message }, { status: 428 });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Không viết được kịch bản." },
      { status: 500 },
    );
  }
}
