import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getJob, saveJob } from "@/lib/store";
import type { Job, Scene } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

const CLIP_ROOT = path.join(process.cwd(), "public", "clip");

/**
 * Video do NGƯỜI DÙNG đưa vào cho một cảnh — không đi qua fal, không tốn gì.
 *
 * Tách khỏi route sinh clip AI bên cạnh vì hai thứ khác nhau về bản chất: một
 * bên là lượt gửi tốn tiền cần ghi sổ trước khi biết kết quả, một bên là chép
 * file. Nhét chung vào một route thì cái thứ hai thừa hưởng mọi cảnh báo và mọi
 * lớp ghi sổ của cái thứ nhất.
 *
 * Đây là đường DUY NHẤT để đưa cảnh quay thật vào bản dựng. Với video giới
 * thiệu một tổ chức có thật thì nó quan trọng hơn tầng sinh clip: cảnh quay
 * thật không cần dán nhãn, không cần ai tin, và không bao giờ bị đọc thành bịa.
 */

const ALLOWED = ["mp4", "mov", "m4v", "webm"];
/** Đủ cho một cảnh vài giây ở 1080p; chặn sớm để không nuốt cả file gốc 4K. */
const MAX_BYTES = 200 * 1024 * 1024;

async function patchScene(
  jobId: string,
  sceneId: string,
  patch: Partial<Scene>,
): Promise<Job | null> {
  const fresh = await getJob(jobId);
  if (!fresh?.storyboard) return null;
  return saveJob({
    ...fresh,
    storyboard: {
      ...fresh.storyboard,
      scenes: fresh.storyboard.scenes.map((s) =>
        s.id === sceneId ? { ...s, ...patch } : s,
      ),
    },
  } as Job);
}

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job?.storyboard)
    return NextResponse.json(
      { error: "Không tìm thấy bản dựng." },
      { status: 404 },
    );

  const form = await req.formData();
  const file = form.get("file");
  const sceneId = String(form.get("sceneId") ?? "");

  if (!(file instanceof File))
    return NextResponse.json({ error: "Chưa chọn file." }, { status: 400 });

  const scene = job.storyboard.scenes.find((s) => s.id === sceneId);
  if (!scene)
    return NextResponse.json({ error: "Không tìm thấy cảnh." }, { status: 404 });

  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  if (!ALLOWED.includes(ext))
    return NextResponse.json(
      { error: `Định dạng .${ext} chưa hỗ trợ. Dùng: ${ALLOWED.join(", ")}.` },
      { status: 400 },
    );
  if (file.size > MAX_BYTES)
    return NextResponse.json(
      { error: `File ${(file.size / 1048576).toFixed(0)}MB, vượt trần 200MB.` },
      { status: 400 },
    );

  const dir = path.join(CLIP_ROOT, id);
  await fs.mkdir(dir, { recursive: true });
  // Tên có hậu tố "-tay" để không đè lên clip AI của cùng cảnh — người dựng đổi
  // qua đổi lại giữa hai thứ mà không mất cái nào.
  const fileName = `${scene.id}-tay.${ext}`;
  await fs.writeFile(
    path.join(dir, fileName),
    Buffer.from(await file.arrayBuffer()),
  );

  const saved = await patchScene(id, scene.id, {
    videoUrl: `/clip/${id}/${fileName}`,
    videoStatus: "done",
    videoMessage: `Video tự đưa vào: ${file.name}`,
  });
  return NextResponse.json({ job: saved });
}

/**
 * Gỡ video khỏi cảnh.
 *
 * KHÔNG xoá file trên đĩa. Với clip AI đó là tiền đã tiêu rồi — xoá đi là muốn
 * dùng lại phải trả lần nữa. Cảnh chỉ thôi trỏ vào nó.
 */
export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  const { sceneId } = (await req.json().catch(() => ({}))) as {
    sceneId?: string;
  };
  const saved = await patchScene(id, String(sceneId ?? ""), {
    videoUrl: "",
    videoStatus: "idle",
    videoMessage: "",
  });
  if (!saved)
    return NextResponse.json(
      { error: "Không tìm thấy bản dựng." },
      { status: 404 },
    );
  return NextResponse.json({ job: saved });
}
