import { z } from "zod";

/* ------------------------------------------------------------------ *
 * Ba khái niệm nền tảng của studio:
 *
 *   Công thức (Recipe)  — bộ xương video, tái sử dụng cho mọi đối tượng
 *   Hồ sơ    (Subject)  — dữ liệu về một khoa / trường / doanh nghiệp
 *   Bản dựng (Job)      — Công thức × Hồ sơ, đi qua 4 cổng duyệt
 * ------------------------------------------------------------------ */

export const SUBJECT_KINDS = [
  "khoa",
  "truong",
  "doanh-nghiep",
  "san-pham",
  "series",
] as const;
export type SubjectKind = (typeof SUBJECT_KINDS)[number];

export const SUBJECT_KIND_LABEL: Record<SubjectKind, string> = {
  khoa: "Khoa / ngành",
  truong: "Trường",
  "doanh-nghiep": "Doanh nghiệp",
  "san-pham": "Sản phẩm",
  series: "Chuỗi tập (nhật ký)",
};

/**
 * Cách đặt một ảnh vào khung dọc.
 *
 * "auto" để hệ thống tự chọn theo độ phân giải thật của ảnh — xem
 * `resolveFraming` trong src/remotion/components/Plate.tsx. Chỉ ghi đè khi mắt
 * người nhìn thấy phương án khác hợp hơn.
 */
export const FRAMINGS = ["auto", "full", "window", "card"] as const;
export type Framing = (typeof FRAMINGS)[number];

export const FRAMING_LABEL: Record<Framing, string> = {
  auto: "Tự chọn theo độ phân giải",
  full: "Tràn khung",
  window: "Cửa sổ phim",
  card: "Ảnh tư liệu (thẻ nhỏ)",
};

export const MediaAssetSchema = z.object({
  id: z.string(),
  url: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Nhãn để công thức tự chọn ảnh hợp cảnh: "hook", "toan-canh", "chi-tiet", "nguoi", "logo" */
  tag: z.string().default("chi-tiet"),
  caption: z.string().default(""),
  /**
   * Điểm nhìn của ảnh, theo tỉ lệ 0–1.
   *
   * Ảnh ngang đặt vào khung dọc luôn phải cắt bớt. Cắt giữa một cách máy móc là
   * cách nhanh nhất để mất mặt người hoặc mất chủ thể — cùng một tấm ảnh, cắt
   * đúng chỗ thì thành cảnh quay, cắt sai thì thành ảnh minh hoạ.
   *
   * Mặc định y = 0,42 chứ không phải 0,5: trong ảnh tư liệu, người và chủ thể
   * gần như luôn nằm hơi cao hơn tâm khung.
   */
  focusX: z.number().min(0).max(1).default(0.5),
  focusY: z.number().min(0).max(1).default(0.42),
  framing: z.enum(FRAMINGS).default("auto"),
  /**
   * Ảnh này do AI sinh ra, không phải ảnh chụp thật.
   *
   * Đánh dấu vĩnh viễn, không có nút gỡ. Với video giới thiệu một tổ chức có
   * thật, dựng ra "cơ sở vật chất" hay "sinh viên" bằng AI rồi trình bày như
   * ảnh tư liệu là bịa bằng hình — đúng bản chất với điều mà luật "không bịa
   * số liệu" đã cấm, chỉ khác phương tiện. Phụ huynh đến thăm trường và không
   * thấy cái xưởng đó là mất niềm tin, và đó là thiệt hại thật.
   *
   * Nhãn này để giao diện cảnh báo, và để sau này chặn ảnh sinh khỏi những vai
   * trò mang tính chứng thực.
   */
  aiGenerated: z.boolean().default(false),
  /** Câu lệnh đã dùng để sinh. Giữ lại để tái tạo hoặc sửa nhỏ. */
  prompt: z.string().default(""),
});
export type MediaAsset = z.infer<typeof MediaAssetSchema>;

export const HighlightSchema = z.object({
  label: z.string(),
  detail: z.string().default(""),
});
export type Highlight = z.infer<typeof HighlightSchema>;

export const StatSchema = z.object({
  value: z.number(),
  unit: z.string().default(""),
  label: z.string(),
});
export type Stat = z.infer<typeof StatSchema>;

export const TestimonialSchema = z.object({
  quote: z.string().default(""),
  author: z.string().default(""),
  role: z.string().default(""),
});
export type Testimonial = z.infer<typeof TestimonialSchema>;

/**
 * Một tập trong chuỗi nhật ký kiểu "100 ngày làm X".
 *
 * Thể loại này khác hẳn video giới thiệu: người xem không theo dõi ĐỐI TƯỢNG
 * mà theo dõi TIẾN TRÌNH. Con số ngày chính là hook — "Ngày 1/100" tự nó tạo
 * tò mò và một lời cam kết công khai, thứ mà không tiêu đề nào mua được.
 */
export const SeriesSchema = z.object({
  /** "100 ngày xây dựng kênh TikTok" */
  title: z.string().default(""),
  /**
   * Câu chào ký hiệu — nói NGUYÊN VĂN ở giây đầu của MỌI tập.
   *
   * Đây không phải trang trí. Với chuỗi hằng ngày, câu chào lặp lại là ba thứ
   * cùng lúc: dấu hiệu nhận ra series trong một giây, nghi thức khiến người xem
   * thấy quen thuộc, và câu mà khán giả nhại lại trong phần bình luận. Series
   * không có câu chào riêng thì mỗi tập là một video lạ.
   *
   * Dùng {{day}} để chèn số ngày.
   */
  greeting: z.string().default(""),
  /** Câu chốt ký hiệu, cũng lặp lại mọi tập. */
  signoff: z.string().default(""),
  /** Tên người dẫn, nếu muốn xưng danh trong câu chào. */
  hostName: z.string().default(""),
  totalDays: z.number().int().positive().default(100),
  day: z.number().int().positive().default(1),
  /** Chủ đề của riêng tập này */
  topic: z.string().default(""),
  /** Những việc đã làm hôm nay — mỗi việc thành một cảnh */
  actions: z.array(z.string()).default([]),
  /** MỘT bài học duy nhất của tập. Nhồi nhiều bài học là hỏng cả tập. */
  lesson: z.string().default(""),
  /** Câu nhử cho tập sau — cơ chế kéo người xem quay lại */
  tomorrow: z.string().default(""),
  /** Số liệu tiến trình, ví dụ số follower hiện tại. Để trống nếu chưa có. */
  metric: z.string().default(""),
  metricLabel: z.string().default(""),
});
export type Series = z.infer<typeof SeriesSchema>;

export const BrandSchema = z.object({
  primary: z.string().default("#0B3D91"),
  accent: z.string().default("#F2A104"),
  logoUrl: z.string().default(""),
});
export type Brand = z.infer<typeof BrandSchema>;

export const SubjectSchema = z.object({
  id: z.string(),
  kind: z.enum(SUBJECT_KINDS),
  /** "Cơ khí" */
  name: z.string().min(1, "Cần tên đối tượng"),
  /** "Trường Cao đẳng Xây dựng số 1" */
  parentName: z.string().default(""),
  /** Thông điệp lõi — câu duy nhất người xem phải nhớ */
  tagline: z.string().default(""),
  /** "2,5 năm" */
  duration: z.string().default(""),
  /** "70%" */
  practiceRatio: z.string().default(""),
  equipment: z.array(z.string()).default([]),
  highlights: z.array(HighlightSchema).default([]),
  /**
   * Số liệu tuyển sinh. CỐ Ý để trống theo mặc định — con số sai trong video
   * tuyển sinh gây hại thật, nên phải do trường cung cấp.
   */
  stats: z.array(StatSchema).default([]),
  /** Phương án thay thế khi chưa có số liệu: logo/tên doanh nghiệp đã tuyển sinh viên */
  partners: z.array(z.string()).default([]),
  /** Vị trí công việc sau tốt nghiệp — trả lời câu hỏi "ra trường làm gì" */
  careers: z.array(z.string()).default([]),
  /** Điều kiện và cách xét tuyển */
  admission: z.string().default(""),
  /** Học phí — để trống nếu chưa có con số chính thức */
  tuition: z.string().default(""),
  /** Lời cựu sinh viên. Cảnh thuyết phục nhất trong video tuyển sinh. */
  testimonial: TestimonialSchema.default({}),
  ctaLine: z.string().default(""),
  hotline: z.string().default(""),
  website: z.string().default(""),
  brand: BrandSchema.default({}),
  /** Dữ liệu chuỗi tập — chỉ dùng khi kind = "series". */
  series: SeriesSchema.default({}),
  /** Giọng đọc Gemini dùng cho mọi video của đối tượng này. */
  voiceName: z.string().default("Kore"),
  media: z.array(MediaAssetSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Subject = z.infer<typeof SubjectSchema>;

/* ------------------------------ Storyboard ------------------------------ */

export const SCENE_ROLES = [
  "hook",
  "dinh-vi",
  "diem-manh",
  "so-lieu",
  "chung-thuc",
  "cta",
] as const;
export type SceneRole = (typeof SCENE_ROLES)[number];

export const SCENE_ROLE_LABEL: Record<SceneRole, string> = {
  hook: "Mở đầu",
  "dinh-vi": "Định vị",
  "diem-manh": "Điểm mạnh",
  "so-lieu": "Số liệu",
  "chung-thuc": "Chứng thực",
  cta: "Kêu gọi",
};

export const MOTIONS = [
  "dolly-in",
  "dolly-out",
  "push-in",
  "pull-out",
  "pan-left",
  "pan-right",
  "still",
] as const;
export type Motion = (typeof MOTIONS)[number];

export const MOTION_LABEL: Record<Motion, string> = {
  "dolly-in": "Tiến lại gần (có phối cảnh)",
  "dolly-out": "Lùi ra xa (có phối cảnh)",
  "push-in": "Phóng to (phẳng)",
  "pull-out": "Thu nhỏ (phẳng)",
  "pan-left": "Lia trái",
  "pan-right": "Lia phải",
  still: "Đứng yên",
};

export const MOTION_HINT: Record<Motion, string> = {
  "dolly-in":
    "Máy quay đi tới, có xoay nhẹ nên phối cảnh đổi thật — cảm giác lại gần. Hợp cảnh toàn cảnh trường, xưởng.",
  "dolly-out":
    "Máy quay lùi lại, mở dần ra khung rộng. Hợp cảnh mở đầu hoặc kết.",
  "push-in": "Phóng to đơn thuần, phối cảnh không đổi. An toàn cho ảnh nhỏ.",
  "pull-out": "Thu nhỏ đơn thuần.",
  "pan-left": "Lia ngang sang trái.",
  "pan-right": "Lia ngang sang phải.",
  still: "Không chuyển động. Dùng cho ảnh độ phân giải thấp.",
};

export const LAYOUTS = [
  "full-bleed",
  "stat",
  "logo-wall",
  "outro",
  "quote",
] as const;
export type Layout = (typeof LAYOUTS)[number];

export const LAYOUT_LABEL: Record<Layout, string> = {
  "full-bleed": "Hình tràn khung, chữ dưới",
  stat: "Con số lớn",
  "logo-wall": "Tường logo đối tác",
  quote: "Câu trích dẫn",
  outro: "Cảnh kết (danh thiếp)",
};

/**
 * Vì sao bố cục phải chọn được bằng tay, không để mặc Claude.
 *
 * Ba trong năm bố cục KHÔNG dùng hình của cảnh: `logo-wall` và `outro` luôn vẽ
 * nền đồ hoạ, nên ảnh hay clip gán cho cảnh đó bị bỏ đi lặng lẽ. Trước khi có
 * bảng này, người dựng không có cách nào biết — họ gán ảnh, thấy ảnh không lên,
 * và tưởng hệ thống hỏng. Tệ hơn: sinh clip AI cho một cảnh `logo-wall` là mất
 * tiền thật để lấy về một file không bao giờ được phát.
 */
export const LAYOUT_HINT: Record<Layout, string> = {
  "full-bleed":
    "Mặc định. Hình phủ kín khung, khối chữ neo ngay dưới đáy hình.",
  stat: "Con số đếm lên trên nền hình đã làm tối. Cần điền ô số liệu, không có số thì cảnh tự rơi về tràn khung.",
  "logo-wall":
    "KHÔNG dùng hình của cảnh — luôn là nền lưới đồ hoạ. Dành cho danh sách đối tác.",
  quote: "Dấu ngoặc kép lớn trên nền hình đã làm tối. Dành cho lời cựu sinh viên.",
  outro:
    "KHÔNG dùng hình của cảnh, và không nhận phụ đề. Tên, hotline, website đã nằm sẵn trên khung.",
};

export const SceneSchema = z.object({
  id: z.string(),
  role: z.enum(SCENE_ROLES),
  /** Lời đọc. Rỗng = cảnh câm (chỉ tiếng động + chữ). */
  narration: z.string().default(""),
  /**
   * Dòng nhãn rất nhỏ phía trên chữ lớn — "KHOA CƠ KHÍ CHẾ TẠO", "XƯỞNG HÀN".
   *
   * Tác dụng điện ảnh của nó lớn hơn kích thước: mắt bắt được ngữ cảnh trước
   * khi đọc câu chính, nên câu chính được phép ngắn đi. Ngắn đi là đẹp hơn.
   */
  kicker: z.string().default(""),
  /** Chữ lớn trên màn hình. Ngắn — đây không phải phụ đề. */
  onScreenText: z.string().default(""),
  /** Dòng phụ nhỏ dưới chữ lớn */
  onScreenSubtext: z.string().default(""),
  mediaId: z.string().nullable().default(null),
  motion: z.enum(MOTIONS).default("push-in"),
  layout: z.enum(LAYOUTS).default("full-bleed"),
  stat: StatSchema.nullable().default(null),
  partners: z.array(z.string()).default([]),
  durationInFrames: z.number().int().positive(),
  /**
   * "estimated" = thời lượng suy ra từ số chữ (giọng nháp).
   * "measured"  = đã đo bằng file giọng đọc thật.
   * "locked"    = người dựng tự đặt, máy không được tính lại.
   *
   * Phân biệt hai cái đầu là lý do hình dựng trước không phải làm lại khi có
   * giọng. Cái thứ ba dành cho nhịp dựng tay: một cảnh chuyển không lời dài
   * đúng 0,9 giây là quyết định của người dựng, không phải kết quả của phép chia.
   */
  durationSource: z.enum(["estimated", "measured", "locked"]).default("estimated"),
  /**
   * Clip do AI sinh cho cảnh này (Veo image-to-video).
   *
   * Có clip thì cảnh phát clip thay vì làm động ảnh tĩnh. Đây là nấc đắt nhất
   * và cũng là nấc duy nhất cho ra chuyển động thật — ảnh tĩnh biến đổi bằng
   * CSS mãi vẫn là "ảnh được làm động", không thành "cảnh quay".
   */
  videoUrl: z.string().default(""),
  /** Mô tả chuyển động máy quay gửi cho Veo. */
  videoPrompt: z.string().default(""),
  videoStatus: z.enum(["idle", "running", "done", "error"]).default("idle"),
  videoMessage: z.string().default(""),
  /** Bậc engine dùng cho cảnh này — quyết định giá. */
  videoTier: z.string().default("long"),
  /**
   * Lệnh máy quay gửi cho model sinh clip — xem CLIP_MOVES trong src/lib/clip.ts.
   *
   * Cố ý TÁCH khỏi `motion`. `motion` là chuyển động CSS trên một tấm ảnh tĩnh,
   * nên nó chỉ có thể phóng, thu và lia — không có lệnh nào trong đó tả được
   * "máy đi theo người đang bước". Model sinh clip thì làm được, vì nó sinh
   * khung hình mới. Nhồi lệnh của clip vào `motion` là ép Plate.tsx phải diễn
   * "đi theo người" bằng cách trượt một tấm ảnh — kết quả tệ hơn cả đứng yên.
   */
  videoMove: z.string().default("theo-canh"),
  /** Phong cách hình gửi cho model — xem VISUAL_STYLES trong src/lib/styles.ts. */
  videoStyle: z.string().default("tai-lieu"),
  /** File giọng đọc đã sinh cho cảnh này. */
  audioUrl: z.string().default(""),
  /** Độ dài file giọng, tính bằng giây. Nguồn sự thật khi durationSource = "measured". */
  audioSeconds: z.number().default(0),
  /**
   * Dấu vân của lời đọc lúc sinh giọng. Lời đổi mà vân không khớp nghĩa là file
   * giọng đã cũ — giao diện cảnh báo thay vì lặng lẽ dùng giọng sai.
   */
  audioFor: z.string().default(""),
});
export type Scene = z.infer<typeof SceneSchema>;

/**
 * Bộ màu phim áp lên TOÀN BỘ video.
 *
 * Đây là thứ quan trọng nhất khiến tám tấm ảnh chụp bằng điện thoại ở bốn thời
 * điểm khác nhau trông như cùng một bộ phim. Không có lớp này thì mỗi cảnh một
 * nhiệt độ màu, và mắt đọc ngay ra "album ảnh", không phải "video".
 */
export const LOOKS = ["thep", "am", "tram", "moc"] as const;
export type Look = (typeof LOOKS)[number];

export const LOOK_LABEL: Record<Look, string> = {
  thep: "Thép — bóng lạnh, sáng ấm (xưởng, kỹ thuật)",
  am: "Ấm — nắng, da người (sự kiện, con người)",
  tram: "Trầm — bạc màu, tương phản thấp (tư liệu)",
  moc: "Mộc — không hiệu ứng, giữ nguyên màu gốc",
};

/**
 * Nhạc nền.
 *
 * Một file cho cả video, không phải mỗi cảnh một file. Nhạc là thứ chạy XUYÊN
 * QUA các nhát cắt — đó chính là việc của nó: nối những cảnh rời thành một
 * mạch. Cắt nhạc theo cảnh là làm hỏng đúng cái tác dụng ấy.
 *
 * KHÔNG dùng AI sinh nhạc cho video thương mại — bài học đã ghi trong README.
 * Dùng thư viện có bản quyền rõ ràng.
 */
export const MusicSchema = z.object({
  url: z.string().default(""),
  /** Âm lượng nền khi KHÔNG có lời đọc, 0–1. */
  gain: z.number().min(0).max(1).default(0.22),
  /**
   * Tự hạ nhạc khi có lời.
   *
   * Bật mặc định vì đây là lỗi phổ biến nhất của video tự dựng: nhạc để nguyên
   * một mức từ đầu tới cuối, và lời đọc phải chen qua nó. Tai người tách giọng
   * khỏi nhạc kém hơn ta tưởng — chỉ cần hạ nhạc vài decibel là lời rõ hẳn.
   */
  duck: z.boolean().default(true),
});
export type Music = z.infer<typeof MusicSchema>;

export const StoryboardSchema = z.object({
  fps: z.number().int().positive().default(30),
  width: z.number().int().positive().default(1080),
  height: z.number().int().positive().default(1920),
  look: z.enum(LOOKS).default("thep"),
  music: MusicSchema.default({}),
  /**
   * Phụ đề chạy theo lời đọc. Bật mặc định: phần lớn người xem short-form
   * xem tắt tiếng, không có phụ đề là mất nội dung với họ.
   */
  subtitles: z.boolean().default(true),
  /**
   * Hạt phim.
   *
   * Bật mặc định vì trên ảnh chụp thật nó là kết cấu — xem ghi chú đầu look.ts.
   * Nhưng nó là thứ DUY NHẤT trong cả bộ lọc phim thay đổi theo từng khung
   * hình: lát hạt trượt 137px mỗi khung, ba mươi lần một giây. Trên nền phẳng
   * hoặc trên hình vector, không có nhiễu sẵn để hoà vào, và mắt đọc ra đúng
   * một thứ — chớp nháy.
   *
   * Giảm biên độ theo cảnh (`texture` trong FilmOverlay) chữa được phần lớn,
   * nhưng không chữa được mọi bản dựng: video thiên về đồ hoạ và chữ thì gần
   * như cảnh nào cũng là nền phẳng. Với những bản đó, tắt hẳn là câu trả lời
   * đúng, và nó phải là một công tắc của người dựng chứ không phải một hằng số
   * chôn trong bộ màu.
   */
  grain: z.boolean().default(true),
  scenes: z.array(SceneSchema),
});
export type Storyboard = z.infer<typeof StoryboardSchema>;

/** Props truyền thẳng vào composition Remotion. */
export const VideoPropsSchema = z.object({
  storyboard: StoryboardSchema,
  subject: SubjectSchema,
});
export type VideoProps = z.infer<typeof VideoPropsSchema>;

/* --------------------------------- Job --------------------------------- */

export const JOB_STAGES = [
  "kich-ban",
  "storyboard",
  "hinh-anh",
  "xuat-ban",
] as const;
export type JobStage = (typeof JOB_STAGES)[number];

export const JOB_STAGE_LABEL: Record<JobStage, string> = {
  "kich-ban": "Kịch bản",
  storyboard: "Storyboard",
  "hinh-anh": "Hình ảnh",
  "xuat-ban": "Xuất bản",
};

export const RenderStateSchema = z.object({
  status: z.enum(["idle", "running", "done", "error"]).default("idle"),
  progress: z.number().min(0).max(1).default(0),
  outputUrl: z.string().default(""),
  message: z.string().default(""),
  startedAt: z.string().default(""),
  finishedAt: z.string().default(""),
});
export type RenderState = z.infer<typeof RenderStateSchema>;

/**
 * Sổ chi phí của một bản dựng.
 *
 * Ghi lại thứ ĐÃ TIÊU, không phải thứ ước tính. Hai khoản duy nhất tốn tiền
 * thật là giọng đọc và clip AI — render chạy trên máy nên bằng không.
 *
 * Lưu số ký tự chứ không lưu số tiền: đơn giá đổi theo gói cước và theo mô hình,
 * còn số ký tự đã đọc thì vĩnh viễn đúng. Quy ra tiền là việc của lúc hiển thị.
 */
export const SpendSchema = z.object({
  /** Tổng ký tự đã gửi cho TTS, cộng dồn qua mọi lần sinh lại. */
  ttsCharacters: z.number().default(0),
  /** Số lần gọi API đọc — mỗi lần đều bị tính phí tối thiểu. */
  ttsCalls: z.number().default(0),
  ttsModel: z.string().default(""),
  /** Mỗi lượt sinh clip AI là một dòng. Đây là khoản đắt nhất. */
  clips: z
    .array(
      z.object({
        sceneId: z.string(),
        tierId: z.string(),
        model: z.string(),
        /** Chi phí tương đối so với bậc rẻ nhất. */
        costX: z.number().default(1),
        at: z.string(),
      }),
    )
    .default([]),
});
export type Spend = z.infer<typeof SpendSchema>;

export const JobSchema = z.object({
  id: z.string(),
  title: z.string(),
  subjectId: z.string(),
  recipeId: z.string(),
  stage: z.enum(JOB_STAGES).default("kich-ban"),
  /** Cổng nào đã được người duyệt bấm xác nhận */
  approved: z
    .object({
      "kich-ban": z.boolean().default(false),
      storyboard: z.boolean().default(false),
      "hinh-anh": z.boolean().default(false),
    })
    .default({}),
  storyboard: StoryboardSchema.nullable().default(null),
  /** Ghi lại kịch bản do Claude sinh, để so sánh khi sinh lại */
  scriptSource: z.enum(["mau", "claude"]).default("mau"),
  spend: SpendSchema.default({}),
  render: RenderStateSchema.default({}),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Job = z.infer<typeof JobSchema>;
