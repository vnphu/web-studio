import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  buildClipPrompt,
  generateClip,
  getTier,
  MissingFalKeyError,
} from "@/lib/clip";
import { getJob, getSubject, saveJob } from "@/lib/store";
import type { Job, Scene } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

const CLIP_ROOT = path.join(process.cwd(), "public", "clip");

/**
 * Sinh clip AI cho MỘT cảnh.
 *
 * Cố ý không có nút "sinh tất cả". Đây là bước tốn tiền thật cho từng cảnh —
 * một video mười hai cảnh bấm nhầm một cái là mất tiền mười hai lần. Người
 * dùng phải chọn từng cảnh và thấy rõ bậc giá trước khi bấm.
 */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as {
    sceneId?: string;
    tierId?: string;
    prompt?: string;
    moveId?: string;
    styleId?: string;
  };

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

  const scene = job.storyboard.scenes.find((s) => s.id === body.sceneId);
  if (!scene)
    return NextResponse.json({ error: "Không tìm thấy cảnh." }, { status: 404 });

  const asset = subject.media.find((m) => m.id === scene.mediaId);
  if (!asset)
    return NextResponse.json(
      {
        error:
          "Cảnh này chưa có ảnh. Image-to-video cần một ảnh gốc để neo bố cục — gán ảnh cho cảnh trước đã.",
      },
      { status: 400 },
    );

  const tier = getTier(body.tierId ?? scene.videoTier);
  const seconds = scene.durationInFrames / job.storyboard.fps;
  const moveId = body.moveId ?? scene.videoMove ?? "theo-canh";
  const styleId = body.styleId ?? scene.videoStyle ?? "tai-lieu";

  /**
   * Câu lệnh tự dựng lại khi lệnh máy quay hoặc phong cách ĐỔI.
   *
   * Bản trước ưu tiên `scene.videoPrompt` đã lưu bất kể có gì đổi, và nó lặp lại
   * đúng cái bẫy mà dấu vân giọng đã mắc một lần: người dùng đổi thông số để
   * chữa một cảnh chưa đạt, hệ thống lặng lẽ gửi lại nguyên câu lệnh cũ, và
   * cảnh ra y hệt. Lần đó mất 12 file giọng hỏng; ở đây mỗi lần là tiền thật.
   *
   * Câu lệnh sửa tay (`body.prompt`) vẫn thắng — đó là ý muốn rõ ràng của người
   * dựng, và nó được lưu lại nên lần sau vẫn còn.
   */
  const auto = buildClipPrompt({
    subject: subject.parentName
      ? `${subject.name}, ${subject.parentName}`
      : subject.name,
    sceneText: scene.onScreenText,
    motion: scene.motion,
    mediaTag: asset.tag,
    moveId,
    styleId,
  });
  const settingsChanged =
    moveId !== (scene.videoMove ?? "theo-canh") ||
    styleId !== (scene.videoStyle ?? "tai-lieu");
  const prompt =
    body.prompt?.trim() || (settingsChanged ? auto : scene.videoPrompt || auto);

  const recordClipSpend = async (
    jobId: string,
    entry: Job["spend"]["clips"][number],
  ) => {
    const fresh = await getJob(jobId);
    if (!fresh) return;
    await saveJob({
      ...fresh,
      spend: { ...fresh.spend, clips: [...fresh.spend.clips, entry] },
    });
  };

  const patch = async (p: Partial<Scene>) => {
    const fresh = await getJob(id);
    if (!fresh?.storyboard) return;
    await saveJob({
      ...fresh,
      storyboard: {
        ...fresh.storyboard,
        scenes: fresh.storyboard.scenes.map((s) =>
          s.id === scene.id ? { ...s, ...p } : s,
        ),
      },
    } as Job);
  };

  await patch({
    videoStatus: "running",
    videoMessage: `Đang sinh bằng ${tier.label}…`,
    videoPrompt: prompt,
    videoTier: tier.id,
    videoMove: moveId,
    videoStyle: styleId,
  });

  /**
   * Ghi sổ ngay tại đây, TRƯỚC khi biết kết quả.
   *
   * fal.ai tính tiền theo lượt gửi, không theo lượt thành công — và chế độ hỏng
   * khó chịu nhất của nó là tác vụ báo hoàn tất nhưng không kèm video, lúc đó
   * `clip.ts` render lại bằng model dự phòng và tiền đã mất hai lần. Chỉ ghi sổ
   * khi thành công là sổ sẽ nhỏ hơn hoá đơn thật.
   */
  await recordClipSpend(id, {
    sceneId: scene.id,
    tierId: tier.id,
    model: tier.model,
    costX: tier.costX,
    at: new Date().toISOString(),
  });

  // Chạy nền: một clip mất một đến ba phút, không giữ kết nối HTTP.
  void (async () => {
    try {
      const imagePath = path.join(
        process.cwd(),
        "public",
        asset.url.replace(/^\//, ""),
      );
      const result = await generateClip({
        imagePath,
        prompt,
        aspect: "9:16",
        seconds,
        tierId: tier.id,
        moveId,
      });

      const dir = path.join(CLIP_ROOT, id);
      await fs.mkdir(dir, { recursive: true });
      const fileName = `${scene.id}.mp4`;
      await fs.writeFile(path.join(dir, fileName), result.buffer);

      await patch({
        videoUrl: `/clip/${id}/${fileName}`,
        videoStatus: "done",
        videoMessage: result.usedFallback
          ? `Engine chính không trả video, đã render lại bằng ${result.modelUsed}.`
          : `Xong bằng ${result.modelUsed}.`,
      });
    } catch (err) {
      await patch({
        videoStatus: "error",
        videoMessage:
          err instanceof MissingFalKeyError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Không sinh được clip.",
      });
    }
  })();

  return NextResponse.json({ ok: true, tier: tier.label, prompt }, { status: 202 });
}
