import { NextResponse } from "next/server";
import { renderJob } from "@/lib/render";
import { getJob, getSubject, saveJob } from "@/lib/store";

type Ctx = { params: Promise<{ id: string }> };

/** Cổng 4 — bước duy nhất tốn thời gian và tài nguyên thật. */
export async function POST(_req: Request, { params }: Ctx) {
  const { id } = await params;

  const job = await getJob(id);
  if (!job?.storyboard)
    return NextResponse.json(
      { error: "Không tìm thấy bản dựng." },
      { status: 404 },
    );

  if (job.render.status === "running")
    return NextResponse.json({ error: "Đang render rồi." }, { status: 409 });

  const subject = await getSubject(job.subjectId);
  if (!subject)
    return NextResponse.json(
      { error: "Hồ sơ không còn tồn tại." },
      { status: 400 },
    );

  await saveJob({
    ...job,
    stage: "xuat-ban",
    render: {
      ...job.render,
      status: "running",
      progress: 0,
      message: "Đang xếp hàng…",
      outputUrl: "",
      startedAt: new Date().toISOString(),
      finishedAt: "",
    },
  });

  // Chạy nền: render mất vài phút, không giữ kết nối HTTP. Giao diện hỏi lại
  // tiến độ qua GET /api/jobs/[id].
  void renderJob(id, subject);

  return NextResponse.json({ ok: true }, { status: 202 });
}
