import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getSubject, MEDIA_DIR, newId, saveSubject } from "@/lib/store";
import { MediaAssetSchema } from "@/lib/types";

/**
 * Nhận ảnh cho kho của một hồ sơ.
 *
 * Kích thước ảnh do trình duyệt đo và gửi kèm — tránh phải cài thư viện xử lý
 * ảnh chỉ để đọc hai con số. Kích thước quan trọng vì Ken Burns phóng vào ảnh:
 * ảnh nhỏ hơn 2 lần khung xuất sẽ cho răng cưa và nhấp nháy.
 */
export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  const subjectId = String(form.get("subjectId") ?? "");
  const tag = String(form.get("tag") ?? "chi-tiet");
  const width = Number(form.get("width") ?? 0);
  const height = Number(form.get("height") ?? 0);

  if (!(file instanceof File))
    return NextResponse.json({ error: "Thiếu file ảnh." }, { status: 400 });

  const subject = await getSubject(subjectId);
  if (!subject)
    return NextResponse.json({ error: "Không tìm thấy hồ sơ." }, { status: 404 });

  const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase();
  if (!["jpg", "jpeg", "png", "webp", "avif"].includes(ext))
    return NextResponse.json(
      { error: "Chỉ nhận JPG, PNG, WebP hoặc AVIF." },
      { status: 400 },
    );

  const id = newId("md");
  const fileName = `${id}.${ext}`;

  await fs.mkdir(MEDIA_DIR, { recursive: true });
  await fs.writeFile(
    path.join(MEDIA_DIR, fileName),
    Buffer.from(await file.arrayBuffer()),
  );

  const asset = MediaAssetSchema.parse({
    id,
    url: `/media/${fileName}`,
    width: width || 1920,
    height: height || 1080,
    tag,
    caption: file.name,
  });

  await saveSubject({ ...subject, media: [...subject.media, asset] });
  return NextResponse.json(asset);
}

export async function DELETE(req: Request) {
  const { subjectId, mediaId } = (await req.json()) as {
    subjectId: string;
    mediaId: string;
  };

  const subject = await getSubject(subjectId);
  if (!subject)
    return NextResponse.json({ error: "Không tìm thấy hồ sơ." }, { status: 404 });

  const asset = subject.media.find((m) => m.id === mediaId);
  if (asset) {
    await fs.rm(path.join(MEDIA_DIR, path.basename(asset.url)), {
      force: true,
    });
  }

  await saveSubject({
    ...subject,
    media: subject.media.filter((m) => m.id !== mediaId),
  });
  return NextResponse.json({ ok: true });
}
