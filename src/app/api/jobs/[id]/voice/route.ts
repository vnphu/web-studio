import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getJob, getSubject, saveJob } from "@/lib/store";
import { narrationContextKey } from "@/lib/fingerprint";
import { framesForAudio } from "@/lib/timing";
import {
  ELEVEN_MODEL,
  MissingGeminiKeyError,
  narrationFingerprint,
  speakScript,
  ttsEngineTag,
} from "@/lib/tts";
import type { Scene } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

const AUDIO_ROOT = path.join(process.cwd(), "public", "giong");

/**
 * Sinh giọng đọc cho toàn bộ cảnh có lời.
 *
 * Sau bước này, thời lượng mọi cảnh có lời chuyển từ "ước lượng theo số chữ"
 * sang "đo bằng file thật" — và vì hai con số vốn sát nhau, storyboard đã dựng
 * không phải làm lại.
 */
export async function POST(_req: Request, { params }: Ctx) {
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

  const voice = subject.voiceName || "Kore";
  const dir = path.join(AUDIO_ROOT, id);
  await fs.mkdir(dir, { recursive: true });

  const fps = job.storyboard.fps;
  const next: Scene[] = [];
  let created = 0;
  let reused = 0;

  /**
   * Lời đọc của các cảnh, theo đúng thứ tự — để mỗi câu biết câu trước và câu
   * sau của nó là gì. Không có thứ này thì mỗi cảnh được đọc như một bài riêng,
   * và ghép lại nghe như nhiều người thay nhau đọc.
   */
  const lines = job.storyboard.scenes.map((s) => s.narration.trim());
  const engine = ttsEngineTag();
  let spentChars = 0;
  let spentCalls = 0;

  /**
   * Đọc trước cả bài, rồi cắt ra từng cảnh.
   *
   * Chỉ gọi API MỘT lần cho cả video — xem speakScript(). Vì thế dấu vân của
   * mọi cảnh đều là toàn bộ kịch bản: sửa một câu là cách đọc cả bài đổi theo,
   * nên tất cả phải được cắt lại. Chỉ khi không câu nào đổi thì mới bỏ qua.
   */
  const anyStale = job.storyboard.scenes.some((s, index) => {
    if (!s.narration.trim()) return false;
    const key = narrationFingerprint(
      narrationContextKey(lines, index, engine),
      voice,
      engine,
    );
    return s.audioFor !== key || !s.audioUrl;
  });

  try {
    const spoken = anyStale ? await speakScript(lines, voice) : [];
    if (anyStale) {
      // Ghi sổ NGAY khi thật sự gọi API, không ghi theo dự định. Ghi trước rồi
      // gọi thì lần gọi hỏng vẫn bị tính vào chi phí.
      spentChars = lines.filter(Boolean).join(" ").length;
      spentCalls = 1;
    }

    for (const [index, sceneItem] of job.storyboard.scenes.entries()) {
      const text = sceneItem.narration.trim();

      // Cảnh câm: bỏ file giọng cũ nếu có, giữ thời lượng ước lượng.
      if (!text) {
        next.push({
          ...sceneItem,
          audioUrl: "",
          audioSeconds: 0,
          audioFor: "",
          durationSource: "estimated",
        });
        continue;
      }

      const fingerprint = narrationFingerprint(
        narrationContextKey(lines, index, engine),
        voice,
        engine,
      );

      if (!anyStale) {
        reused++;
        next.push(sceneItem);
        continue;
      }

      const { wav, seconds } = spoken[index];
      const fileName = `${sceneItem.id}.wav`;
      await fs.writeFile(path.join(dir, fileName), wav);
      created++;

      next.push({
        ...sceneItem,
        audioUrl: `/giong/${id}/${fileName}`,
        audioSeconds: seconds,
        audioFor: fingerprint,
        durationInFrames: framesForAudio(seconds, fps),
        durationSource: "measured",
      });
    }
  } catch (err) {
    if (err instanceof MissingGeminiKeyError)
      return NextResponse.json({ error: err.message }, { status: 428 });
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Không sinh được giọng đọc.",
      },
      { status: 500 },
    );
  }

  const saved = await saveJob({
    ...job,
    storyboard: { ...job.storyboard, scenes: next },
    spend: {
      ...job.spend,
      ttsCharacters: job.spend.ttsCharacters + spentChars,
      ttsCalls: job.spend.ttsCalls + spentCalls,
      ttsModel: ELEVEN_MODEL,
    },
  });

  const totalSeconds =
    next.reduce((n, s) => n + s.durationInFrames, 0) / fps;

  return NextResponse.json({
    job: saved,
    created,
    reused,
    voice,
    totalSeconds,
  });
}
