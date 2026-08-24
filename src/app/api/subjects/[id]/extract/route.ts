import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { MissingApiKeyError, SCRIPT_MODEL } from "@/lib/claude";
import { getSubject, saveSubject } from "@/lib/store";
import { SubjectSchema } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Điền hồ sơ từ một khối văn bản.
 *
 * Đây là chỗ tốn công nhất của cả hệ thống: nhập tay một hồ sơ là mười lăm ô,
 * nhân với năm mươi trường là bảy trăm rưỡi lần gõ. Dán nguyên đoạn giới thiệu
 * của khoa vào rồi để mô hình bóc ra là bỏ được gần hết khối đó.
 *
 * Ràng buộc quan trọng nhất: KHÔNG suy diễn. Thà để trống còn hơn đoán — vì ô
 * bị đoán sai sẽ lặng lẽ đi thẳng vào video tuyển sinh.
 */

const SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string", description: "Tên khoa/ngành/doanh nghiệp. Rỗng nếu không rõ." },
    parentName: { type: "string", description: "Tên trường hoặc tổ chức mẹ." },
    tagline: { type: "string", description: "Thông điệp lõi, một câu ngắn. Được phép tự viết từ nội dung." },
    duration: { type: "string", description: "Thời gian đào tạo, ví dụ '3 năm'. Rỗng nếu không nêu." },
    practiceRatio: { type: "string", description: "Tỉ lệ thực hành dạng '70%'. Rỗng nếu không nêu." },
    equipment: { type: "array", items: { type: "string" }, description: "Tên máy móc, thiết bị được nhắc tới." },
    highlights: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string", description: "Tối đa 6 tiếng" },
          detail: { type: "string", description: "Một câu giải thích" },
        },
        required: ["label", "detail"],
        additionalProperties: false,
      },
      description: "Tối đa 4 điểm mạnh, rút từ nội dung.",
    },
    careers: { type: "array", items: { type: "string" }, description: "Vị trí công việc sau tốt nghiệp." },
    partners: { type: "array", items: { type: "string" }, description: "Doanh nghiệp/khách hàng được nêu tên." },
    stats: {
      type: "array",
      items: {
        type: "object",
        properties: {
          value: { type: "number" },
          unit: { type: "string" },
          label: { type: "string" },
        },
        required: ["value", "unit", "label"],
        additionalProperties: false,
      },
      description:
        "CHỈ điền khi văn bản ghi rõ một CON SỐ cụ thể. Không có số thì để mảng rỗng. Tuyệt đối không suy ra.",
    },
    admission: { type: "string", description: "Cách xét tuyển." },
    tuition: { type: "string", description: "Học phí. Rỗng nếu không nêu con số." },
    hotline: { type: "string" },
    website: { type: "string" },
    ctaLine: { type: "string", description: "Câu chốt kêu gọi, được phép tự viết." },
    missing: {
      type: "array",
      items: { type: "string" },
      description:
        "Liệt kê bằng tiếng Việt những thông tin quan trọng mà văn bản KHÔNG có, để người dùng biết cần bổ sung gì.",
    },
  },
  required: [
    "name", "parentName", "tagline", "duration", "practiceRatio", "equipment",
    "highlights", "careers", "partners", "stats", "admission", "tuition",
    "hotline", "website", "ctaLine", "missing",
  ],
  additionalProperties: false,
} as const;

const SYSTEM = `Bạn bóc thông tin từ văn bản giới thiệu để điền vào hồ sơ làm video.

LUẬT CỨNG:

1. CHỈ lấy thông tin CÓ TRONG văn bản. Không suy diễn, không lấy từ kiến thức nền của bạn, không "đoán cho hợp lý". Ô nào văn bản không nói thì để rỗng.

2. Trường "stats" nguy hiểm nhất: chỉ điền khi văn bản ghi rõ một con số cụ thể (ví dụ "95% có việc làm"). KHÔNG có số thì để mảng rỗng. Đây là video tuyển sinh thật — con số bịa gây hại thật.

3. Hai ô được phép tự viết vì chúng là câu chữ chứ không phải dữ kiện: "tagline" và "ctaLine". Viết ngắn, dùng ngôn ngữ của văn bản, xưng hô "bạn".

4. "missing" là nơi bạn nói thẳng còn thiếu gì quan trọng — người dùng dựa vào đó để biết cần đi hỏi thêm.

Trả lời hoàn toàn bằng tiếng Việt.`;

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const { text } = (await req.json().catch(() => ({}))) as { text?: string };

  if (!text?.trim())
    return NextResponse.json({ error: "Chưa có nội dung để bóc." }, { status: 400 });

  const existing = await getSubject(id);
  if (!existing)
    return NextResponse.json({ error: "Không tìm thấy hồ sơ." }, { status: 404 });

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey)
    return NextResponse.json(
      { error: new MissingApiKeyError().message },
      { status: 428 },
    );

  try {
    const client = new Anthropic({ apiKey });
    const res = await client.messages.create({
      model: SCRIPT_MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { format: { type: "json_schema", schema: SCHEMA } },
      messages: [
        {
          role: "user",
          content: `Loại đối tượng: ${existing.kind}\n\nVăn bản:\n\n${text.trim()}`,
        },
      ],
    });

    if (res.stop_reason === "refusal")
      return NextResponse.json(
        { error: "Claude từ chối xử lý nội dung này." },
        { status: 400 },
      );

    const block = res.content.find((b) => b.type === "text");
    if (!block || block.type !== "text")
      return NextResponse.json({ error: "Không nhận được kết quả." }, { status: 500 });

    const parsed = JSON.parse(block.text) as Record<string, unknown> & {
      missing: string[];
    };
    const { missing, ...fields } = parsed;

    // Giữ lại những gì đã nhập tay: chỉ ghi đè khi mô hình thực sự có giá trị.
    const merged: Record<string, unknown> = { ...existing };
    for (const [k, v] of Object.entries(fields)) {
      const empty =
        v === "" || v === null || (Array.isArray(v) && v.length === 0);
      if (!empty) merged[k] = v;
    }

    const subject = SubjectSchema.parse(merged);
    return NextResponse.json({ subject: await saveSubject(subject), missing });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bóc thông tin thất bại." },
      { status: 500 },
    );
  }
}
