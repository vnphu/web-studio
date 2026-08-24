import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  buildCharacterPrompt,
  buildScenePrompt,
  buildWalkerPrompt,
  generateImage,
  LANDSCAPE_SIZE,
  VERTICAL_SIZE,
} from "@/lib/anh";
import { getVisualStyle } from "@/lib/styles";
import { MissingFalKeyError } from "@/lib/clip";
import { getSubject, MEDIA_DIR, newId, saveSubject } from "@/lib/store";
import { MediaAssetSchema } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Sinh một ảnh vào kho của hồ sơ.
 *
 * Ba chế độ, khác nhau ở chỗ có ảnh tham chiếu hay không:
 *
 *   nhan-vat  — tạo nhân vật lần đầu, từ chữ
 *   canh      — cảnh CÓ nhân vật đó, kèm ảnh tham chiếu để giữ mặt và trang phục
 *   tu-do     — ảnh bất kỳ từ chữ
 *
 * Chạy đồng bộ chứ không chạy nền như sinh clip: một ảnh mất khoảng hai mươi
 * giây, đủ nhanh để người dùng đứng đợi, và đợi xong thấy ngay kết quả thì
 * quyết định sinh lại hay không dễ hơn nhiều.
 */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as {
    mode?: "nhan-vat" | "canh" | "tu-do";
    /** Mô tả nhân vật (nhan-vat) hoặc câu lệnh thô (tu-do). */
    prompt?: string;
    /** Cho chế độ "canh". */
    action?: string;
    setting?: string;
    light?: string;
    /** Ảnh nhân vật đã có trong kho, làm tham chiếu. */
    referenceMediaId?: string;
    tag?: string;
    /** Phong cách hình — xem VISUAL_STYLES trong src/lib/styles.ts. */
    styleId?: string;
    /** Ảnh này sẽ làm đầu vào cho clip có người đi lại: cần thấy cả chân. */
    forWalking?: boolean;
    /**
     * Khổ ảnh. "ngang" cho bản YouTube 16:9, mặc định là dọc 9:16.
     *
     * Phải là một tham số RIÊNG chứ không suy từ câu lệnh: `image_size` mới là
     * thứ quyết định khổ ảnh, còn chữ "horizontal 16:9" trong câu lệnh thì
     * model đọc rồi bỏ qua nếu kích thước nói khác.
     */
    khung?: "doc" | "ngang";
  };

  const subject = await getSubject(id);
  if (!subject)
    return NextResponse.json({ error: "Không tìm thấy hồ sơ." }, { status: 404 });

  const mode = body.mode ?? "tu-do";
  const styleId = body.styleId ?? "tai-lieu";
  const forWalking = body.forWalking === true;

  let prompt: string;
  if (mode === "nhan-vat") {
    if (!body.prompt?.trim())
      return NextResponse.json(
        { error: "Cần mô tả nhân vật." },
        { status: 400 },
      );
    // Nhân vật sẽ đi lại trong clip thì phải dựng ảnh toàn thân, thấy cả chân —
    // xem ghi chú ở buildWalkerPrompt.
    prompt = forWalking
      ? buildWalkerPrompt({ look: body.prompt.trim(), styleId })
      : buildCharacterPrompt({ look: body.prompt.trim(), styleId });
  } else if (mode === "canh") {
    if (!body.action?.trim() || !body.setting?.trim())
      return NextResponse.json(
        { error: "Cảnh cần cả hành động lẫn bối cảnh." },
        { status: 400 },
      );
    prompt = buildScenePrompt({
      action: body.action.trim(),
      setting: body.setting.trim(),
      light: body.light?.trim(),
      styleId,
      forWalking,
    });
  } else {
    if (!body.prompt?.trim())
      return NextResponse.json({ error: "Cần câu lệnh." }, { status: 400 });
    prompt = body.prompt.trim();
  }

  // Ảnh tham chiếu gửi đi dưới dạng data URL — fal không với được vào máy này.
  const references: string[] = [];
  if (body.referenceMediaId) {
    const ref = subject.media.find((m) => m.id === body.referenceMediaId);
    if (!ref)
      return NextResponse.json(
        { error: "Không tìm thấy ảnh tham chiếu trong kho." },
        { status: 400 },
      );
    const bytes = await fs.readFile(
      path.join(process.cwd(), "public", ref.url.replace(/^\//, "")),
    );
    const ext = path.extname(ref.url).toLowerCase();
    const mime = ext === ".png" ? "image/png" : "image/jpeg";
    references.push(`data:${mime};base64,${bytes.toString("base64")}`);
  }

  try {
    const result = await generateImage({
      prompt,
      references,
      size: body.khung === "ngang" ? LANDSCAPE_SIZE : VERTICAL_SIZE,
    });

    const mediaId = newId("md");
    const fileName = `${mediaId}.png`;
    await fs.mkdir(MEDIA_DIR, { recursive: true });
    await fs.writeFile(path.join(MEDIA_DIR, fileName), result.buffer);

    const asset = MediaAssetSchema.parse({
      id: mediaId,
      url: `/media/${fileName}`,
      // Kích thước ĐỌC TỪ FILE, không phải kích thước đã yêu cầu — model có thể
      // bỏ qua yêu cầu đó, và bộ máy đóng khung tin vào hai con số này.
      width: result.width || 1080,
      height: result.height || 1920,
      tag: body.tag ?? (mode === "nhan-vat" ? "nhan-vat" : "chi-tiet"),
      // Ghi phong cách vào chú thích, không chỉ vào câu lệnh.
      //
      // Nhãn `aiGenerated` nói ảnh này do máy sinh, nhưng nó không nói ảnh
      // GIỐNG ảnh chụp hay không — và đó mới là điều quyết định ảnh có bị người
      // xem đọc thành bằng chứng hay không. Một hình ký hoạ và một ảnh photoreal
      // đều mang cùng một nhãn, trong khi chỉ cái thứ hai gây hại. Xem ghi chú
      // đầu file src/lib/styles.ts.
      caption:
        (mode === "nhan-vat" ? "Nhân vật (AI)" : "Ảnh AI") +
        ` — ${getVisualStyle(styleId).label}`,
      aiGenerated: true,
      prompt,
    });

    const saved = await saveSubject({
      ...subject,
      media: [...subject.media, asset],
    });

    return NextResponse.json({
      asset,
      modelUsed: result.modelUsed,
      usedFallback: result.usedFallback,
      mediaCount: saved.media.length,
    });
  } catch (err) {
    if (err instanceof MissingFalKeyError)
      return NextResponse.json({ error: err.message }, { status: 428 });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Không sinh được ảnh." },
      { status: 500 },
    );
  }
}
