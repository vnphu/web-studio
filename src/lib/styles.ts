import type { Look } from "./types";

/**
 * Phong cách hình = LUẬT VIẾT PROMPT, đúng cách `genres.ts` làm với thể loại.
 *
 * Trước file này, studio chỉ có MỘT phong cách hình, và nó bị cắm cứng vào đuôi
 * mọi câu lệnh: `"Photoreal, natural colour, 35mm documentary look."` ở
 * `anh.ts`, `"Documentary footage at X"` ở `clip.ts`. Ba "bộ màu" trong
 * `look.ts` KHÔNG thay được điều đó — chúng là bộ lọc CSS đặt LÊN TRÊN kết quả,
 * nên đổi bộ màu chỉ đổi nhiệt độ màu của cùng một thứ. Muốn ra hoạt hoạ hay
 * tranh vẽ thì phải đổi câu lệnh, không phải đổi bộ lọc.
 *
 * MỘT ĐIỀU NGƯỢC TRỰC GIÁC, và nó là lý do trường `photoreal` tồn tại:
 *
 *   Phong cách KHÔNG ảnh thật thì TRUNG THỰC HƠN, không phải kém hơn.
 *
 * Luật số 3 của studio cấm dựng "cơ sở vật chất" của một tổ chức có thật bằng
 * AI, vì một tấm ảnh giống ảnh chụp sẽ được người xem đọc là bằng chứng: phụ
 * huynh đến thăm trường, không thấy cái xưởng đó, và mất niềm tin. Nhưng một
 * hình vẽ tay rõ ràng là hình vẽ thì không ai đọc thành bằng chứng — nó đọc ra
 * là hình minh hoạ, đúng như tranh minh hoạ trên tờ rơi tuyển sinh mấy chục năm
 * nay. Cho nên với hồ sơ chưa có ảnh thật, đường an toàn không phải là "sinh
 * ảnh photoreal rồi dán nhãn AI ở đâu đó", mà là **chọn một phong cách mà mắt
 * người tự phân loại được**.
 *
 * Vì vậy `photoreal: true` là thứ giao diện phải cảnh báo, còn `photoreal:
 * false` thì không.
 */

export interface VisualStyle {
  id: string;
  label: string;
  note: string;
  /**
   * Đuôi tả chất hình cho câu lệnh SINH ẢNH.
   *
   * Đặt ở cuối vì model đọc phần đầu là nội dung, phần cuối là chất liệu — đảo
   * lại thì chất liệu lấn nội dung và ra ảnh đúng phong cách nhưng sai chủ thể.
   */
  imageLook: string;
  /** Câu mở đầu cho câu lệnh SINH CLIP. Nhận tên đối tượng. */
  clipOpening: (subject: string) => string;
  /** Đuôi tả chất hình cho câu lệnh sinh clip. */
  clipLook: string;
  /** Thứ cần tránh riêng cho phong cách này, cộng vào bộ tránh chung. */
  avoid: string;
  /**
   * Hình ra có thể bị người xem đọc thành ảnh chụp thật không?
   *
   * `true` → giao diện phải cảnh báo khi dùng cho tổ chức có thật.
   * `false` → mắt người tự phân loại được, không cần cảnh báo.
   */
  photoreal: boolean;
  /** Bộ màu phim đi cùng. Gợi ý, không ép. */
  suggestedLook: Look;
}

/**
 * Bộ tránh chung — áp cho MỌI phong cách, không phong cách nào được gỡ.
 *
 * Dòng về chữ viết là một bài học đã đo, không phải đề phòng: chỉ cần câu lệnh
 * NHẮC tới chữ — kể cả khi ý là chừa chỗ TRỐNG cho chữ — là model vẽ chữ vào
 * đúng vùng đó, và vì nó không biết viết, cái nó vẽ ra là những dòng nguệch
 * ngoạc vô nghĩa nằm ngay chỗ đáng lẽ để trống.
 */
export const AVOID_ALWAYS =
  "avoid any lettering, avoid captions, avoid signage, avoid watermark, avoid logo";

/**
 * Ghép các mảnh thành một câu: hoa chữ đầu, một dấu chấm ở cuối.
 *
 * Có vẻ nhỏ nhưng nó chữa một lỗi thật. Mọi mảnh `avoid` đều viết thường vì
 * chúng được nối vào giữa câu ở tầng clip, nhưng ở tầng ảnh cùng mảnh đó lại
 * ĐỨNG ĐẦU câu — nối tay thì ra `", Avoid any lettering"` giữa câu hoặc
 * `"avoid logo."` mở đầu câu, và mỗi lần thêm một mảnh mới là một lần phải nhớ
 * lại quy ước. Gom vào một chỗ thì không phải nhớ.
 */
export function sentence(...parts: string[]): string {
  const body = parts
    .map((p) => p.trim().replace(/[.\s]+$/, ""))
    .filter(Boolean)
    .join(", ");
  if (!body) return "";
  return `${body[0].toUpperCase()}${body.slice(1)}.`;
}

export const VISUAL_STYLES: VisualStyle[] = [
  {
    id: "tai-lieu",
    label: "Phim tài liệu — ảnh thật",
    note: "Mặc định. Giống ảnh chụp. Chỉ dùng khi nội dung ĐÚNG là chuyện có thật ở nơi đó.",
    imageLook: "Photoreal, natural colour, 35mm documentary look",
    clipOpening: (s) => `Documentary footage at ${s}.`,
    clipLook:
      "Photoreal, natural colour, 35mm documentary look, preserve the original composition and details",
    avoid: "avoid staged posing, avoid stock-photo smiles",
    photoreal: true,
    suggestedLook: "tram",
  },
  {
    id: "dien-anh",
    label: "Điện ảnh — ống kính rộng, nền mờ",
    note: "Vẫn là ảnh thật nhưng dàn dựng rõ: nền mờ sâu, tương phản mạnh. Hợp cảnh chủ lực.",
    imageLook:
      "Cinematic still, anamorphic wide lens, shallow depth of field, deep contrast, motivated practical lighting",
    clipOpening: (s) => `Cinematic scene filmed at ${s}.`,
    clipLook:
      "Anamorphic wide lens, shallow depth of field, deep contrast, motivated practical lighting, preserve the original composition",
    avoid: "avoid flat even lighting, avoid busy background",
    photoreal: true,
    suggestedLook: "thep",
  },
  {
    id: "hoat-hoa",
    label: "Hoạt hoạ 2D — mảng màu phẳng",
    note: "Mắt người đọc ra ngay là hình vẽ, nên KHÔNG bị hiểu là bằng chứng. Đường an toàn khi chưa có ảnh thật.",
    imageLook:
      "Flat 2D vector illustration, bold clean outlines, limited flat colour palette, simple geometric shapes, no gradients",
    clipOpening: (s) => `Animated 2D illustration of ${s}.`,
    clipLook:
      "Flat 2D vector animation, bold clean outlines, limited flat colour palette, smooth simple motion",
    avoid:
      "avoid photorealism, avoid three-dimensional shading, avoid textured brush strokes",
    photoreal: false,
    suggestedLook: "am",
  },
  {
    id: "ba-chieu",
    label: "3D dựng hình — nhân vật tròn khối",
    note: "Nhân vật kiểu phim hoạt hình 3D. Rõ là dựng, không phải chụp.",
    imageLook:
      "Stylised 3D render, soft rounded forms, clay-like matte surfaces, soft global illumination, gentle rim light",
    clipOpening: (s) => `Stylised 3D animation set at ${s}.`,
    clipLook:
      "Stylised 3D render, soft rounded forms, clay-like matte surfaces, soft global illumination, smooth weighted motion",
    avoid: "avoid photorealistic skin, avoid harsh specular highlights",
    photoreal: false,
    suggestedLook: "am",
  },
  {
    id: "ky-hoa",
    label: "Ký hoạ — nét bút và màu nước",
    note: "Nét vẽ tay, màu loang. Đọc ra là hình minh hoạ, giống tranh trên tờ rơi tuyển sinh.",
    imageLook:
      "Hand-drawn ink sketch with watercolour washes, visible pencil under-drawing, paper grain, loose confident linework",
    clipOpening: (s) => `Hand-drawn illustrated sequence of ${s}.`,
    clipLook:
      "Hand-drawn ink and watercolour, visible paper grain, loose linework, gentle drifting motion",
    avoid: "avoid photorealism, avoid digital airbrush smoothness",
    photoreal: false,
    suggestedLook: "tram",
  },
  {
    id: "bang-cu",
    label: "Băng hình cũ — nhiễu và bạc màu",
    note: "Giả băng VHS/8mm. Hợp cảnh hồi tưởng, mốc thời gian, mở đầu chuỗi nhật ký.",
    imageLook:
      "Faded analogue video still, heavy chroma noise, soft blooming highlights, low saturation, slight horizontal smear",
    clipOpening: (s) => `Archival analogue video of ${s}.`,
    clipLook:
      "Faded analogue video, chroma noise, blooming highlights, low saturation, subtle tape warble in the image",
    avoid: "avoid crisp modern sharpness, avoid clean blacks",
    photoreal: true,
    suggestedLook: "tram",
  },
];

export function getVisualStyle(id: string): VisualStyle {
  return VISUAL_STYLES.find((s) => s.id === id) ?? VISUAL_STYLES[0];
}
