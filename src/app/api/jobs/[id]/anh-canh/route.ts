import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { readImageSize } from "@/lib/anh";
import {
  getJob,
  getSubject,
  MEDIA_DIR,
  newId,
  saveJob,
  saveSubject,
} from "@/lib/store";
import { MediaAssetSchema, type Job } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Tải một ảnh THẲNG vào một cảnh, không phải đi vòng qua trang hồ sơ.
 *
 * Vì sao cần đường riêng dù `/api/upload` đã thêm ảnh vào kho được: nó chỉ làm
 * một nửa việc. Muốn đổi ảnh của một cảnh, người dựng phải rời Studio, sang
 * trang hồ sơ, tải lên, quay lại, rồi tìm ảnh vừa tải trong một ô xổ đang liệt
 * kê cả chục ảnh tên giống nhau. Bốn thao tác và một lần mất ngữ cảnh, cho một
 * việc lẽ ra là một thao tác.
 *
 * Route này gộp: chép file, đọc kích thước thật, thêm vào kho, gán vào cảnh —
 * rồi trả về CẢ hồ sơ lẫn bản dựng để giao diện cập nhật ngay mà không phải
 * tải lại trang.
 *
 * Đây cũng là đường để ảnh THẬT vào bản dựng, và ảnh thật luôn thắng ảnh AI:
 * nó không cần dán nhãn, không ai đọc nhầm nó thành bịa.
 */

const ALLOWED = ["jpg", "jpeg", "png", "webp"];
const MAX_BYTES = 30 * 1024 * 1024;

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job?.storyboard)
    return NextResponse.json(
      { error: "Không tìm thấy bản dựng." },
      { status: 404 },
    );

  const subject = await getSubject(job.subjectId);
  if (!subject)
    return NextResponse.json(
      { error: "Hồ sơ không còn tồn tại." },
      { status: 400 },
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
      { error: `File ${(file.size / 1048576).toFixed(0)}MB, vượt trần 30MB.` },
      { status: 400 },
    );

  const buffer = Buffer.from(await file.arrayBuffer());
  const mediaId = newId("md");
  const fileName = `${mediaId}.${ext}`;
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  await fs.writeFile(path.join(MEDIA_DIR, fileName), buffer);

  /**
   * Kích thước ĐỌC TỪ HEADER FILE, không tin vào thứ trình duyệt khai.
   *
   * Bộ máy đóng khung quyết định tràn khung / cửa sổ phim / thẻ tư liệu hoàn
   * toàn bằng hai con số này. Sai số ở đây là ảnh bị phóng quá độ phân giải
   * gốc mà không ai biết, cho tới lúc nhìn bản render thấy rỗ.
   */
  const { width, height } = readImageSize(buffer);

  const asset = MediaAssetSchema.parse({
    id: mediaId,
    url: `/media/${fileName}`,
    width: width || 1080,
    height: height || 1920,
    tag: "chi-tiet",
    caption: file.name,
    aiGenerated: false,
    prompt: "",
  });

  const savedSubject = await saveSubject({
    ...subject,
    media: [...subject.media, asset],
  });

  const savedJob = await saveJob({
    ...job,
    storyboard: {
      ...job.storyboard,
      scenes: job.storyboard.scenes.map((s) =>
        s.id === sceneId ? { ...s, mediaId } : s,
      ),
    },
  } as Job);

  return NextResponse.json({ job: savedJob, subject: savedSubject, asset });
}
