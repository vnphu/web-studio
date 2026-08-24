import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getJob, saveJob } from "@/lib/store";

type Ctx = { params: Promise<{ id: string }> };

const MUSIC_ROOT = path.join(process.cwd(), "public", "nhac");

/** Định dạng nhận được. WAV cố ý không có trong danh sách: file quá nặng. */
const ALLOWED = ["mp3", "m4a", "aac", "ogg", "opus"];

/**
 * Tải nhạc nền lên cho một bản dựng.
 *
 * Một file cho cả video — xem ghi chú ở MusicSchema. Không có nút "sinh nhạc
 * bằng AI", và đó là chủ ý: `polaris-studio-engine` để lại đúng bài học rằng
 * nhạc AI dùng cho video thương mại là rủi ro bản quyền không đáng đổi.
 */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job?.storyboard)
    return NextResponse.json({ error: "Không tìm thấy bản dựng." }, { status: 404 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File))
    return NextResponse.json({ error: "Thiếu file nhạc." }, { status: 400 });

  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  if (!ALLOWED.includes(ext))
    return NextResponse.json(
      { error: `Chỉ nhận ${ALLOWED.join(", ").toUpperCase()}.` },
      { status: 400 },
    );

  await fs.mkdir(MUSIC_ROOT, { recursive: true });
  const fileName = `${id}.${ext}`;
  await fs.writeFile(
    path.join(MUSIC_ROOT, fileName),
    Buffer.from(await file.arrayBuffer()),
  );

  const saved = await saveJob({
    ...job,
    storyboard: {
      ...job.storyboard,
      music: { ...job.storyboard.music, url: `/nhac/${fileName}` },
    },
  });
  return NextResponse.json({ job: saved });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job?.storyboard)
    return NextResponse.json({ error: "Không tìm thấy bản dựng." }, { status: 404 });

  if (job.storyboard.music.url)
    await fs.rm(
      path.join(MUSIC_ROOT, path.basename(job.storyboard.music.url)),
      { force: true },
    );

  const saved = await saveJob({
    ...job,
    storyboard: {
      ...job.storyboard,
      music: { ...job.storyboard.music, url: "" },
    },
  });
  return NextResponse.json({ job: saved });
}
