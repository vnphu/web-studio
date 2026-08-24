import Anthropic from "@anthropic-ai/sdk";
import { MissingApiKeyError, SCRIPT_MODEL } from "./claude";
import { framesForNarration } from "./timing";
import {
  LAYOUTS,
  MOTIONS,
  SCENE_ROLES,
  type Scene,
  type Subject,
} from "./types";

/**
 * Người viết kịch bản.
 *
 * ĐÂY LÀ THAY ĐỔI KIẾN TRÚC QUAN TRỌNG NHẤT của hệ thống.
 *
 * Bản đầu để công thức quyết kết cấu — bao nhiêu cảnh, cảnh nào, thứ tự nào —
 * còn Claude chỉ được sửa chữ trong khung có sẵn. Kết quả là kịch bản đúng
 * form nhưng vô hồn: cảnh một hỏi "học cao đẳng ra làm gì", cảnh mười ba lại
 * hỏi "ra trường làm gì"; ba cảnh liên tiếp chỉ đọc tên máy. Template điền chỗ
 * trống thì mãi ra văn bản kiểu danh sách, không ra kịch bản.
 *
 * Giờ đảo vai: công thức chỉ còn là LUẬT THỂ LOẠI — người xem là ai, mục tiêu
 * gì, cấm gì, dài bao nhiêu. Kết cấu do Claude viết, như một người viết kịch
 * bản thật: tự quyết số cảnh, mạch chuyện, cảnh nào bỏ, cảnh nào dồn.
 *
 * Ba thứ vẫn do code giữ, không giao cho mô hình:
 *   - Thời lượng cảnh (tính từ số chữ, để hình luôn khớp giọng)
 *   - Danh sách ảnh có thật (mô hình chỉ được chọn, không được bịa ra ảnh)
 *   - Luật không bịa số liệu
 */

export interface GenreBrief {
  id: string;
  name: string;
  /** Người xem là ai, đang ở đâu, trong đầu có gì */
  audience: string;
  /** Video này phải làm được gì */
  goal: string;
  /** Luật của thể loại — viết như dặn một người viết, không phải liệt kê tham số */
  rules: string;
  /** Cụm từ, kiểu nội dung phải tránh */
  avoid: string;
  targetSeconds: number;
  width: number;
  height: number;
  fps: number;
  pace: number;
}

const SCENE_SCHEMA = {
  type: "object",
  properties: {
    scenes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          role: { type: "string", enum: [...SCENE_ROLES] },
          narration: {
            type: "string",
            description: "Lời đọc. Để rỗng nếu là cảnh câm.",
          },
          kicker: {
            type: "string",
            description:
              "Nhãn nhỏ viết hoa phía trên chữ lớn, tối đa 3 tiếng — ví dụ 'XƯỞNG HÀN', 'NGHỀ CẮT GỌT KIM LOẠI'. Nói NƠI CHỐN hoặc CHỦ ĐỀ của cảnh, không lặp lại chữ lớn. Được để rỗng.",
          },
          onScreenText: {
            type: "string",
            description: "Chữ LỚN, tối đa 6 tiếng. Không chép lại lời đọc.",
          },
          onScreenSubtext: { type: "string", description: "Dòng nhỏ, tối đa 8 tiếng. Được để rỗng." },
          mediaId: {
            type: "string",
            description:
              "Chọn từ danh sách ảnh đã cho. Chuỗi rỗng nếu cảnh dùng nền màu.",
          },
          motion: { type: "string", enum: [...MOTIONS] },
          layout: { type: "string", enum: [...LAYOUTS] },
          statValue: { type: "number", description: "0 nếu không phải cảnh số liệu." },
          statUnit: { type: "string" },
          statLabel: { type: "string" },
          chips: {
            type: "array",
            items: { type: "string" },
            description: "Danh sách ô chữ cho layout logo-wall. Rỗng nếu không dùng.",
          },
        },
        required: [
          "role", "narration", "kicker", "onScreenText", "onScreenSubtext",
          "mediaId", "motion", "layout", "statValue", "statUnit",
          "statLabel", "chips",
        ],
        additionalProperties: false,
      },
    },
    reasoning: {
      type: "string",
      description:
        "Hai đến ba câu tiếng Việt: mạch của kịch bản này là gì, và bạn đã bỏ những gì.",
    },
  },
  required: ["scenes", "reasoning"],
  additionalProperties: false,
} as const;

const SYSTEM = `Bạn là người viết kịch bản video ngắn dọc 9:16 tiếng Việt. Bạn viết CẢ KẾT CẤU, không phải điền vào khung có sẵn.

CÁCH VIẾT — quan trọng nhất:

Một kịch bản hay có MẠCH, không phải có danh sách. Trước khi viết, hãy quyết một mạch duy nhất rồi bám theo nó. Ví dụ mạch: từ nỗi lo → tới chỗ giải toả; hoặc từ một chi tiết cụ thể → mở ra bức tranh lớn; hoặc theo chân một người.

Vì là mạch nên:
- Mỗi cảnh phải ĐẨY câu chuyện đi tiếp. Cảnh nào chỉ nhắc lại điều đã nói thì BỎ.
- KHÔNG lặp ý dưới cách diễn đạt khác. Hai câu hỏi cùng nội dung ở đầu và cuối là lỗi nặng.
- KHÔNG liệt kê. Ba cảnh liên tiếp mỗi cảnh đọc tên một cái máy là danh sách, không phải kịch bản — hãy dồn vào một cảnh và nói cái đó CHO NGƯỜI XEM ĐƯỢC GÌ.
- Thà mười cảnh có mạch còn hơn mười lăm cảnh đầy đủ thông tin.

CỤ THỂ THẮNG TỔNG QUÁT. "Thiết bị hiện đại" là rỗng. "Cái máy này thầy trò tự chế tạo, mang đi thi thành phố" là kịch bản. Luôn tìm chi tiết cụ thể nhất trong dữ liệu và dùng nó làm trục.

RÀNG BUỘC CỨNG — vi phạm là hỏng sản phẩm:

1. KHÔNG BỊA. Chỉ dùng dữ kiện có trong hồ sơ. Không có số liệu thì không được viết ra bất kỳ tỉ lệ, phần trăm, mức lương hay thứ hạng nào — kể cả khi nó làm kịch bản hay hơn. Đây là video thật, đăng công khai.

2. mediaId chỉ được lấy từ danh sách ảnh đã cho. Không bịa id. Không dùng lại một ảnh quá hai lần. Cảnh không có ảnh hợp thì để chuỗi rỗng — nền màu thương hiệu vẫn đẹp.

3. NGÂN SÁCH CHỮ: mỗi cảnh tối đa khoảng 20 tiếng lời đọc. Dài hơn là giọng bị cắt. Cảnh mở đầu nên để lời đọc RỖNG — chữ và hình tự nói.

4. onScreenText là chữ LỚN trên màn hình, tối đa 6 tiếng, KHÔNG chép lại lời đọc. Nó là thông điệp, lời đọc là câu chuyện.

VỀ layout: dùng "full-bleed" cho hầu hết cảnh; "stat" khi có con số thật; "logo-wall" cho danh sách ngắn dạng ô chữ; "quote" cho lời trích của người thật; "outro" cho cảnh cuối.

VỀ motion: "still" nếu ảnh nhỏ, "push-in"/"pull-out"/"pan-left"/"pan-right" cho ảnh lớn. Mỗi cảnh một chuyển động.

Viết hoàn toàn bằng tiếng Việt.`;

function describeSubject(s: Subject): string {
  const L = (label: string, v: unknown) => {
    if (v === null || v === undefined) return "";
    if (Array.isArray(v)) return v.length ? `${label}: ${v.join(" · ")}` : "";
    const t = String(v).trim();
    return t ? `${label}: ${t}` : "";
  };

  const lines = [
    L("Tên", s.name),
    L("Thuộc", s.parentName),
    L("Thông điệp lõi", s.tagline),
    L("Thời gian đào tạo", s.duration),
    L("Tỉ lệ thực hành", s.practiceRatio),
    L("Thiết bị", s.equipment),
    s.highlights.length
      ? `Điểm mạnh:\n${s.highlights.map((h) => `  - ${h.label}${h.detail ? `: ${h.detail}` : ""}`).join("\n")}`
      : "",
    L("Ra trường làm gì", s.careers),
    L("Doanh nghiệp", s.partners),
    L("Cách xét tuyển", s.admission),
    L("Học phí", s.tuition),
    s.testimonial.quote
      ? `Lời người thật: "${s.testimonial.quote}" — ${[s.testimonial.author, s.testimonial.role].filter(Boolean).join(", ")}`
      : "",
    s.stats.length
      ? `SỐ LIỆU ĐÃ XÁC MINH (chỉ được dùng đúng những số này):\n${s.stats.map((x) => `  - ${x.value}${x.unit} ${x.label}`).join("\n")}`
      : "SỐ LIỆU: CHƯA CÓ. Tuyệt đối không viết ra bất kỳ con số nào.",
    L("Hotline", s.hotline),
    L("Website", s.website),
    L("Câu chốt mong muốn", s.ctaLine),
  ];

  if (s.kind === "series") {
    const S = s.series;
    lines.push(
      "",
      "--- Đây là một tập trong chuỗi nhật ký ---",
      L("Tên chuỗi", S.title),
      S.greeting
        ? `CÂU CHÀO KÝ HIỆU (bắt buộc đặt nguyên văn làm lời đọc của cảnh ĐẦU TIÊN, chỉ thay số ngày): "${S.greeting.replace(/\{\{\s*day\s*\}\}/g, String(S.day))}"`
        : "CÂU CHÀO KÝ HIỆU: chưa có — hãy tự nghĩ một câu chào ngắn, dễ nhại, và dùng nó mở đầu.",
      S.signoff
        ? `CÂU CHỐT KÝ HIỆU (đặt nguyên văn ở cảnh cuối): "${S.signoff}"`
        : "",
      L("Người dẫn", S.hostName),
      `Tập: ngày ${S.day} trên ${S.totalDays}`,
      L("Chủ đề hôm nay", S.topic),
      L("Hôm nay đã làm", S.actions),
      L("Bài học hôm nay", S.lesson),
      L("Ngày mai làm gì", S.tomorrow),
      S.metric ? `Số liệu tiến trình: ${S.metric} ${S.metricLabel}` : "",
    );
  }

  return lines.filter(Boolean).join("\n");
}

function describeMedia(s: Subject): string {
  if (s.media.length === 0)
    return "KHÔNG có ảnh nào. Mọi cảnh để mediaId rỗng, dùng nền màu thương hiệu.";

  return s.media
    .map(
      (m) =>
        `  id=${m.id} | nhãn=${m.tag} | ${m.width}×${m.height}${
          m.width < 1600 ? " (NHỎ — cảnh này nên để motion=still)" : ""
        }${m.caption ? ` | ${m.caption}` : ""}`,
    )
    .join("\n");
}

export interface AuthoredScript {
  scenes: Scene[];
  reasoning: string;
}

let counter = 0;
const sceneId = () => `sc_${Date.now().toString(36)}_${(counter++).toString(36)}`;

export async function authorStoryboard(
  subject: Subject,
  brief: GenreBrief,
): Promise<AuthoredScript> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new MissingApiKeyError();

  const client = new Anthropic({ apiKey });

  const prompt = `# Thể loại: ${brief.name}

NGƯỜI XEM
${brief.audience}

MỤC TIÊU
${brief.goal}

LUẬT CỦA THỂ LOẠI
${brief.rules}

PHẢI TRÁNH
${brief.avoid}

Độ dài mục tiêu: khoảng ${brief.targetSeconds} giây. Bạn tự quyết số cảnh để đạt được — ưu tiên mạch chuyện hơn là đủ số giây.

# Dữ liệu có thật

${describeSubject(subject)}

# Ảnh có sẵn (chỉ được chọn từ đây)

${describeMedia(subject)}

Viết kịch bản.`;

  const res = await client.messages.create({
    model: SCRIPT_MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { format: { type: "json_schema", schema: SCENE_SCHEMA } },
    messages: [{ role: "user", content: prompt }],
  });

  if (res.stop_reason === "refusal")
    throw new Error("Claude từ chối yêu cầu này.");

  const block = res.content.find((b) => b.type === "text");
  if (!block || block.type !== "text")
    throw new Error("Claude không trả về kịch bản.");

  const parsed = JSON.parse(block.text) as {
    reasoning: string;
    scenes: Array<Record<string, never> & {
      role: Scene["role"];
      narration: string;
      kicker: string;
      onScreenText: string;
      onScreenSubtext: string;
      mediaId: string;
      motion: Scene["motion"];
      layout: Scene["layout"];
      statValue: number;
      statUnit: string;
      statLabel: string;
      chips: string[];
    }>;
  };

  const validIds = new Set(subject.media.map((m) => m.id));

  const scenes: Scene[] = parsed.scenes.map((s) => ({
    id: sceneId(),
    role: s.role,
    narration: s.narration.trim(),
    kicker: (s.kicker ?? "").trim().toUpperCase(),
    onScreenText: s.onScreenText.trim(),
    onScreenSubtext: s.onScreenSubtext.trim(),
    // Chặn ảnh bịa: id không có trong kho thì bỏ, dùng nền màu.
    mediaId: validIds.has(s.mediaId) ? s.mediaId : null,
    motion: s.motion,
    layout: s.layout,
    stat:
      s.layout === "stat" && s.statValue
        ? { value: s.statValue, unit: s.statUnit, label: s.statLabel }
        : null,
    partners: s.chips ?? [],
    // Thời lượng do code tính, không giao cho mô hình — đây là thứ giữ cho
    // hình luôn khớp giọng đọc.
    durationInFrames: framesForNarration(
      s.narration,
      s.role,
      brief.fps,
      brief.pace,
    ),
    durationSource: "estimated",
    audioUrl: "",
    audioSeconds: 0,
    audioFor: "",
    videoUrl: "",
    videoPrompt: "",
    videoStatus: "idle",
    videoMessage: "",
    videoTier: "long",
    // Lệnh máy quay và phong cách hình KHÔNG giao cho Claude chọn: cả hai chỉ có
    // nghĩa khi người dựng đã nhìn thấy ảnh nguồn thật của cảnh, và cả hai đều
    // dẫn tới một lần gọi API tốn tiền. Người dựng chọn ở cổng hình ảnh.
    videoMove: "theo-canh",
    videoStyle: "tai-lieu",
  }));

  return { scenes, reasoning: parsed.reasoning };
}
