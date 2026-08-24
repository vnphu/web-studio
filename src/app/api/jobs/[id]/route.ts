import { NextResponse } from "next/server";
import { getRecipe } from "@/lib/recipes";
import { deleteJob, getJob, saveJob } from "@/lib/store";
import { retimeScenes } from "@/lib/timing";
import { JobSchema } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job)
    return NextResponse.json(
      { error: "Không tìm thấy bản dựng." },
      { status: 404 },
    );
  return NextResponse.json(job);
}

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const existing = await getJob(id);
  if (!existing)
    return NextResponse.json(
      { error: "Không tìm thấy bản dựng." },
      { status: 404 },
    );

  const body = await req.json();
  const parsed = JobSchema.safeParse({
    ...existing,
    ...body,
    id: existing.id,
    createdAt: existing.createdAt,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ." },
      { status: 400 },
    );
  }

  const job = parsed.data;

  // Sửa lời đọc là thời lượng cảnh đổi theo. Đây là chỗ hình luôn khớp với
  // giọng: thời lượng suy từ số chữ ngay khi bạn gõ, chứ không đợi có file
  // giọng thật rồi mới phát hiện lệch.
  if (job.storyboard) {
    // Nhịp lấy từ công thức: bản 60 giây thở chậm hơn bản 45 giây, nếu quên
    // truyền vào thì mọi cảnh sẽ co lại về nhịp ngắn ngay lần lưu đầu tiên.
    const pace = getRecipe(job.recipeId)?.pace ?? 1;
    job.storyboard = {
      ...job.storyboard,
      scenes: retimeScenes(job.storyboard.scenes, job.storyboard.fps, pace),
    };
  }

  return NextResponse.json(await saveJob(job));
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  await deleteJob(id);
  return NextResponse.json({ ok: true });
}
