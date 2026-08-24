import Anthropic from "@anthropic-ai/sdk";
import type { Recipe } from "./recipes";
import { countSyllables, SPEECH_SYLLABLES_PER_SECOND } from "./timing";
import type { Scene, Subject } from "./types";

/**
 * Tầng viết lời — Claude nhận storyboard nháp do công thức dựng ra và viết lại
 * lời đọc cho hay hơn.
 *
 * Ba điều được ép cứng, không phụ thuộc vào việc mô hình có nghe lời hay không:
 *   1. Ngân sách chữ mỗi cảnh — tính từ trần thời lượng của vai trò cảnh đó.
 *   2. Không được bịa số liệu — model chỉ nhận đúng những số hồ sơ đã có.
 *   3. Cấu trúc cảnh không đổi — model chỉ sửa chữ, không thêm/bớt cảnh.
 */

export const SCRIPT_MODEL = "claude-opus-5";

export class MissingApiKeyError extends Error {
  constructor() {
    super(
      "Chưa có ANTHROPIC_API_KEY. Tạo file .env.local ở thư mục gốc với dòng ANTHROPIC_API_KEY=sk-ant-... rồi khởi động lại máy chủ.",
    );
    this.name = "MissingApiKeyError";
  }
}

/** Trần số chữ cho một cảnh, suy ngược từ thời lượng đã tính. */
function syllableBudget(scene: Scene, fps: number): number {
  const seconds = scene.durationInFrames / fps;
  // Trừ khoảng lặng đầu/cuối cảnh (0,8s) rồi quy ra số chữ.
  return Math.max(
    0,
    Math.floor((seconds - 0.8) * SPEECH_SYLLABLES_PER_SECOND),
  );
}

const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    scenes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          narration: { type: "string" },
          onScreenText: { type: "string" },
          onScreenSubtext: { type: "string" },
        },
        required: ["id", "narration", "onScreenText", "onScreenSubtext"],
        additionalProperties: false,
      },
    },
    notes: {
      type: "string",
      description:
        "Một hoặc hai câu tiếng Việt cho người duyệt: đã đổi gì và vì sao.",
    },
  },
  required: ["scenes", "notes"],
  additionalProperties: false,
} as const;

interface ScriptResult {
  scenes: Array<{
    id: string;
    narration: string;
    onScreenText: string;
    onScreenSubtext: string;
  }>;
  notes: string;
}

function describeSubject(subject: Subject): string {
  const lines: string[] = [
    `Tên: ${subject.name}`,
    subject.parentName ? `Thuộc: ${subject.parentName}` : "",
    subject.tagline ? `Thông điệp lõi: ${subject.tagline}` : "",
    subject.duration ? `Thời gian học/dùng: ${subject.duration}` : "",
    subject.practiceRatio ? `Tỉ lệ thực hành: ${subject.practiceRatio}` : "",
    subject.equipment.length
      ? `Thiết bị: ${subject.equipment.join(", ")}`
      : "",
    subject.highlights.length
      ? `Điểm mạnh:\n${subject.highlights
          .map((h) => `  - ${h.label}${h.detail ? `: ${h.detail}` : ""}`)
          .join("\n")}`
      : "",
    subject.stats.length
      ? `Số liệu ĐÃ ĐƯỢC XÁC MINH (chỉ được dùng đúng những số này):\n${subject.stats
          .map((s) => `  - ${s.value}${s.unit} ${s.label}`)
          .join("\n")}`
      : "Số liệu: CHƯA CÓ. Tuyệt đối không được bịa bất kỳ con số nào.",
    subject.partners.length
      ? `Doanh nghiệp/khách hàng: ${subject.partners.join(", ")}`
      : "",
    subject.hotline ? `Hotline: ${subject.hotline}` : "",
  ];
  return lines.filter(Boolean).join("\n");
}

const SYSTEM_PROMPT = `Bạn là người viết lời cho video ngắn tiếng Việt, dạng dọc 9:16 đăng TikTok/Reels/Shorts.

Nhiệm vụ: viết lại lời đọc và chữ trên màn hình cho từng cảnh của một storyboard có sẵn.

RÀNG BUỘC CỨNG — vi phạm là hỏng sản phẩm:

1. KHÔNG được thêm, bớt, gộp hay đổi thứ tự cảnh. Trả về đúng số cảnh, đúng thứ tự, đúng id đã cho.

2. KHÔNG được bịa số liệu. Chỉ dùng những con số xuất hiện trong hồ sơ. Nếu hồ sơ ghi "CHƯA CÓ" thì tuyệt đối không viết ra bất kỳ tỉ lệ, phần trăm, mức lương hay thứ hạng nào — kể cả khi điều đó làm lời văn hay hơn. Đây là video tuyển sinh/quảng cáo thật; số sai gây hại thật.

3. NGÂN SÁCH CHỮ là bắt buộc. Mỗi cảnh có giới hạn số chữ ghi rõ bên dưới. Vượt quá là giọng đọc bị cắt giữa câu. Đếm chữ tiếng Việt = số tiếng cách nhau bởi khoảng trắng.

4. Cảnh nào ghi "CẢNH CÂM" thì để narration là chuỗi rỗng — cảnh đó chỉ có chữ trên màn hình và tiếng động.

VỀ CHỮ TRÊN MÀN HÌNH:
- onScreenText là chữ LỚN, tối đa 6 tiếng. Đây không phải phụ đề — đừng chép lại lời đọc.
- onScreenSubtext là dòng nhỏ bên dưới, tối đa 8 tiếng, để trống được.

VỀ GIỌNG VĂN:
- Xưng hô "bạn". Câu ngắn. Động từ mạnh. Không hoa mỹ, không sáo rỗng.
- Viết như đang nói với một người, không phải đọc trước hội trường.`;

export async function writeScript(
  subject: Subject,
  recipe: Recipe,
  scenes: Scene[],
): Promise<{ scenes: Scene[]; notes: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new MissingApiKeyError();

  const client = new Anthropic({ apiKey });

  const sceneBrief = scenes
    .map((scene, i) => {
      const budget = syllableBudget(scene, recipe.fps);
      const seconds = (scene.durationInFrames / recipe.fps).toFixed(1);
      const silent = budget === 0 || scene.narration.trim() === "";
      return [
        `--- Cảnh ${i + 1} (id: ${scene.id}) ---`,
        `Vai trò: ${scene.role}`,
        `Thời lượng: ${seconds}s`,
        silent
          ? `CẢNH CÂM — narration phải là chuỗi rỗng.`
          : `Ngân sách: tối đa ${budget} chữ cho lời đọc.`,
        `Lời đọc nháp: ${scene.narration || "(không có)"}`,
        `Chữ màn hình nháp: ${scene.onScreenText || "(không có)"}`,
        scene.stat
          ? `Cảnh này hiện số liệu: ${scene.stat.value}${scene.stat.unit} ${scene.stat.label}`
          : "",
        scene.partners.length
          ? `Cảnh này hiện logo: ${scene.partners.join(", ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");

  const userPrompt = `# Bối cảnh công thức

${recipe.promptGuide}

Tổng thời lượng mục tiêu: ${recipe.targetSeconds} giây.

# Hồ sơ đối tượng

${describeSubject(subject)}

# Storyboard cần viết lời

${sceneBrief}

Viết lại lời đọc và chữ màn hình cho từng cảnh trên, giữ nguyên id và thứ tự.`;

  const response = await client.messages.create({
    model: SCRIPT_MODEL,
    max_tokens: 16000,
    system: SYSTEM_PROMPT,
    output_config: {
      format: { type: "json_schema", schema: OUTPUT_SCHEMA },
    },
    messages: [{ role: "user", content: userPrompt }],
  });

  if (response.stop_reason === "refusal") {
    throw new Error(
      "Claude từ chối yêu cầu này. Kiểm tra lại nội dung hồ sơ rồi thử lại.",
    );
  }

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("Claude không trả về nội dung. Thử lại.");
  }

  const parsed = JSON.parse(textBlock.text) as ScriptResult;
  const byId = new Map(parsed.scenes.map((s) => [s.id, s]));

  // Ghép ngược vào storyboard gốc. Cảnh nào Claude không trả về thì giữ nguyên
  // bản nháp — cấu trúc storyboard do công thức quyết định, không do model.
  const merged = scenes.map((scene) => {
    const update = byId.get(scene.id);
    if (!update) return scene;
    return {
      ...scene,
      narration: update.narration.trim(),
      onScreenText: update.onScreenText.trim(),
      onScreenSubtext: update.onScreenSubtext.trim(),
    };
  });

  return { scenes: merged, notes: parsed.notes };
}

/** Kiểm tra ngân sách chữ sau khi model trả về — model có thể vượt trần. */
export function overBudgetScenes(
  scenes: Scene[],
  fps: number,
): Array<{ index: number; over: number }> {
  const out: Array<{ index: number; over: number }> = [];
  scenes.forEach((scene, index) => {
    const budget = syllableBudget(scene, fps);
    const actual = countSyllables(scene.narration);
    if (actual > budget) out.push({ index, over: actual - budget });
  });
  return out;
}
