import { framesForNarration } from "./timing";
import type {
  MediaAsset,
  Scene,
  SceneRole,
  Subject,
  SubjectKind,
} from "./types";

/* ------------------------------------------------------------------ *
 * Công thức = bộ xương video dùng lại được.
 *
 * Viết một lần, chạy cho cả trường: đổi hồ sơ là ra video khoa khác,
 * cùng một nhịp, cùng một bộ nhận diện.
 * ------------------------------------------------------------------ */

export interface HookOption {
  id: string;
  label: string;
  /** Mô tả cho người duyệt đọc */
  note: string;
  build: (subject: Subject) => Pick<
    Scene,
    "narration" | "onScreenText" | "onScreenSubtext" | "motion"
  >;
}

export interface Recipe {
  id: string;
  name: string;
  description: string;
  kinds: SubjectKind[];
  width: number;
  height: number;
  fps: number;
  targetSeconds: number;
  /** Hệ số nhịp — video dài thở chậm hơn video ngắn. */
  pace: number;
  hooks: HookOption[];
  /** Hướng dẫn riêng cho Claude khi viết lại lời đọc cho công thức này */
  promptGuide: string;
  build: (subject: Subject, hookId: string) => Scene[];
}

/* ------------------------------ tiện ích ------------------------------ */

let counter = 0;
const sceneId = () => `sc_${Date.now().toString(36)}_${(counter++).toString(36)}`;

/** Bộ chọn ảnh: ưu tiên ảnh đúng nhãn và chưa dùng, để video không lặp hình. */
class MediaPicker {
  private used = new Set<string>();
  constructor(private media: MediaAsset[]) {}

  pick(...tags: string[]): string | null {
    for (const tag of tags) {
      const hit = this.media.find((m) => m.tag === tag && !this.used.has(m.id));
      if (hit) {
        this.used.add(hit.id);
        return hit.id;
      }
    }
    const anyUnused = this.media.find((m) => !this.used.has(m.id));
    if (anyUnused) {
      this.used.add(anyUnused.id);
      return anyUnused.id;
    }
    return this.media[0]?.id ?? null;
  }
}

function scene(
  role: SceneRole,
  fps: number,
  data: Partial<Scene> & { narration?: string },
  pace = 1,
): Scene {
  const narration = data.narration ?? "";
  return {
    id: sceneId(),
    role,
    narration,
    kicker: data.kicker ?? "",
    onScreenText: data.onScreenText ?? "",
    onScreenSubtext: data.onScreenSubtext ?? "",
    mediaId: data.mediaId ?? null,
    motion: data.motion ?? "push-in",
    layout: data.layout ?? "full-bleed",
    stat: data.stat ?? null,
    partners: data.partners ?? [],
    durationInFrames:
      data.durationInFrames ?? framesForNarration(narration, role, fps, pace),
    durationSource: "estimated",
    audioUrl: "",
    audioSeconds: 0,
    audioFor: "",
    videoUrl: "",
    videoPrompt: "",
    videoStatus: "idle",
    videoMessage: "",
    videoTier: "long",
    videoMove: "theo-canh",
    videoStyle: "tai-lieu",
  };
}

const orgName = (s: Subject) =>
  s.parentName ? `${labelFor(s)} ${s.name}` : s.name;

function labelFor(s: Subject): string {
  switch (s.kind) {
    case "khoa":
      return "Khoa";
    case "truong":
      return "Trường";
    default:
      return "";
  }
}

/* --------------------- Công thức 1: khoa nghề 45s --------------------- */

const ngheHooks: HookOption[] = [
  {
    id: "hinh-anh",
    label: "A — Hình ảnh",
    note: "Cảnh nghề cận cảnh, quay chậm. Chữ hiện lên trên nền tối. Mạnh nhất cho short-form.",
    build: () => ({
      narration: "",
      onScreenText: "Đây không phải một lớp học.",
      onScreenSubtext: "",
      motion: "push-in" as const,
    }),
  },
  {
    id: "con-so",
    label: "B — Con số",
    note: "Mở bằng thời gian học. Đánh thẳng vào câu hỏi 'học mấy năm'.",
    build: (s: Subject) => ({
      narration: "",
      onScreenText: s.duration || "2,5 năm",
      onScreenSubtext: "là khoảng cách từ đây…",
      motion: "push-in" as const,
    }),
  },
  {
    id: "cau-hoi",
    label: "C — Câu hỏi thẳng",
    note: "Chạm trực diện nỗi lo của học sinh lớp 12. Trực diện nhưng hơi tiêu cực để mở.",
    build: () => ({
      narration: "",
      onScreenText: "Học cao đẳng ra làm gì?",
      onScreenSubtext: "",
      motion: "still" as const,
    }),
  },
];

const khoaNghe45s: Recipe = {
  id: "khoa-nghe-45s",
  name: "Giới thiệu khoa nghề — 45 giây",
  description:
    "Dọc 9:16 cho TikTok/Reels/Shorts. Đánh vào 4 câu hỏi của học sinh lớp 12: có việc không, lương bao nhiêu, học khó không, học mấy năm.",
  kinds: ["khoa", "truong"],
  width: 1080,
  height: 1920,
  fps: 30,
  targetSeconds: 45,
  pace: 1,
  hooks: ngheHooks,
  promptGuide: `Người xem là HỌC SINH LỚP 12, 17-18 tuổi, đang lướt TikTok. Trong đầu các em có đúng 4 câu hỏi: (1) học xong có xin được việc không, (2) lương bao nhiêu, (3) học có khó không, (4) học mấy năm.

TUYỆT ĐỐI TRÁNH: lịch sử thành lập, số lượng giảng viên, thành tích thi đua, cụm từ "bề dày truyền thống". Đó là nội dung báo cáo, không phải TikTok — người xem bỏ đi ở giây thứ 2.

Lợi thế của cao đẳng nghề so với đại học phải được nói rõ: học ngắn hơn, thực hành nhiều, ra trường có nghề ngay. Thông điệp lõi: "học một cái nghề, không phải một cái bằng".

Giọng văn: xưng hô "bạn", câu ngắn, động từ mạnh, không hoa mỹ.`,

  build(subject, hookId) {
    const fps = this.fps;
    const pick = new MediaPicker(subject.media);
    const scenes: Scene[] = [];

    const hook = this.hooks.find((h) => h.id === hookId) ?? this.hooks[0];
    const hookData = hook.build(subject);
    scenes.push(
      scene("hook", fps, {
        ...hookData,
        mediaId: pick.pick("hook", "chi-tiet"),
        layout: "full-bleed",
      }),
    );

    scenes.push(
      scene("dinh-vi", fps, {
        narration: `${orgName(subject)} — nơi bạn cầm máy từ học kỳ đầu tiên.`,
        onScreenText: orgName(subject),
        onScreenSubtext: subject.parentName,
        mediaId: pick.pick("toan-canh", "nguoi"),
        motion: "pan-right",
      }),
    );

    if (subject.practiceRatio) {
      scenes.push(
        scene("diem-manh", fps, {
          narration: `Không học chay. ${subject.practiceRatio} thời gian của bạn ở trong xưởng.`,
          onScreenText: subject.practiceRatio,
          onScreenSubtext: "thời gian thực hành",
          mediaId: pick.pick("nguoi", "toan-canh"),
          motion: "push-in",
        }),
      );
    }

    if (subject.equipment.length > 0) {
      const list = subject.equipment.slice(0, 3).join(", ");
      scenes.push(
        scene("diem-manh", fps, {
          narration: `${list} — thiết bị đúng như trong nhà máy bạn sẽ đi làm.`,
          onScreenText: "Thiết bị chuẩn doanh nghiệp",
          onScreenSubtext: list,
          mediaId: pick.pick("chi-tiet", "nguoi"),
          motion: "pan-left",
        }),
      );
    }

    if (subject.duration) {
      scenes.push(
        scene("diem-manh", fps, {
          narration: `${subject.duration}. Ngắn hơn đại học gần hai năm. Và bạn ra trường với một cái nghề trong tay.`,
          onScreenText: subject.duration,
          onScreenSubtext: "là xong chương trình",
          mediaId: pick.pick("nguoi", "chi-tiet"),
          motion: "push-in",
        }),
      );
    }

    for (const h of subject.highlights.slice(0, 2)) {
      scenes.push(
        scene("diem-manh", fps, {
          narration: h.detail || h.label,
          onScreenText: h.label,
          mediaId: pick.pick("chi-tiet", "nguoi"),
          motion: "pull-out",
        }),
      );
    }

    // Cổng số liệu: KHÔNG bịa. Có số thì hiện số, không có thì hiện logo
    // doanh nghiệp, không có cả hai thì bỏ hẳn cảnh.
    if (subject.stats.length > 0) {
      scenes.push(
        scene("so-lieu", fps, {
          narration: "",
          onScreenText: "",
          mediaId: pick.pick("toan-canh", "chi-tiet"),
          layout: "stat",
          stat: subject.stats[0],
          motion: "still",
        }),
      );
    } else if (subject.partners.length > 0) {
      scenes.push(
        scene("so-lieu", fps, {
          narration: "Sinh viên của khoa đang làm việc tại đây.",
          onScreenText: "Nơi sinh viên đang làm việc",
          layout: "logo-wall",
          partners: subject.partners.slice(0, 8),
          motion: "still",
        }),
      );
    }

    scenes.push(
      scene("cta", fps, {
        narration:
          subject.ctaLine || `${orgName(subject)}. Tuyển sinh đang mở.`,
        onScreenText: orgName(subject),
        onScreenSubtext: subject.hotline
          ? `Hotline ${subject.hotline}`
          : subject.website,
        layout: "outro",
        motion: "still",
      }),
    );

    return scenes;
  },
};

/* ------------------ Công thức 2: doanh nghiệp / sản phẩm ------------------ */

const dnHooks: HookOption[] = [
  {
    id: "van-de",
    label: "A — Vấn đề",
    note: "Mở bằng nỗi đau khách hàng đang có. Hiệu quả nhất cho quảng cáo.",
    build: (s: Subject) => ({
      narration: "",
      onScreenText: s.tagline || "Bạn đang mất thời gian vì điều này.",
      onScreenSubtext: "",
      motion: "push-in" as const,
    }),
  },
  {
    id: "tuyen-bo",
    label: "B — Tuyên bố",
    note: "Mở bằng thông điệp lõi, không vòng vo. Hợp khi thương hiệu đã có tên tuổi.",
    build: (s: Subject) => ({
      narration: "",
      onScreenText: s.name,
      onScreenSubtext: s.tagline,
      motion: "pull-out" as const,
    }),
  },
];

const doanhNghiep45s: Recipe = {
  id: "doanh-nghiep-45s",
  name: "Giới thiệu doanh nghiệp / sản phẩm — 45 giây",
  description:
    "Dọc 9:16. Cấu trúc: vấn đề → giải pháp → 3 điểm mạnh → bằng chứng → kêu gọi hành động.",
  kinds: ["doanh-nghiep", "san-pham"],
  width: 1080,
  height: 1920,
  fps: 30,
  targetSeconds: 45,
  pace: 1,
  hooks: dnHooks,
  promptGuide: `Người xem là khách hàng tiềm năng đang lướt mạng xã hội, chưa biết gì về thương hiệu.

TUYỆT ĐỐI TRÁNH: "chúng tôi tự hào", "uy tín hàng đầu", "chất lượng vượt trội", năm thành lập, sứ mệnh tầm nhìn. Đó là ngôn ngữ của brochure, không ai tin và không ai nhớ.

Mỗi điểm mạnh phải cụ thể và kiểm chứng được: con số, mốc thời gian, tên khách hàng — không phải tính từ. Nói về LỢI ÍCH người xem nhận được, không phải tính năng sản phẩm.

Giọng văn: xưng hô "bạn", câu ngắn, cụ thể.`,

  build(subject, hookId) {
    const fps = this.fps;
    const pick = new MediaPicker(subject.media);
    const scenes: Scene[] = [];

    const hook = this.hooks.find((h) => h.id === hookId) ?? this.hooks[0];
    scenes.push(
      scene("hook", fps, {
        ...hook.build(subject),
        mediaId: pick.pick("hook", "chi-tiet"),
      }),
    );

    scenes.push(
      scene("dinh-vi", fps, {
        narration: subject.tagline || `${subject.name} giải quyết việc đó.`,
        onScreenText: subject.name,
        onScreenSubtext: subject.tagline,
        mediaId: pick.pick("toan-canh", "chi-tiet"),
        motion: "pan-right",
      }),
    );

    for (const h of subject.highlights.slice(0, 3)) {
      scenes.push(
        scene("diem-manh", fps, {
          narration: h.detail || h.label,
          onScreenText: h.label,
          onScreenSubtext: h.detail && h.detail !== h.label ? "" : "",
          mediaId: pick.pick("chi-tiet", "nguoi"),
          motion: "push-in",
        }),
      );
    }

    if (subject.stats.length > 0) {
      scenes.push(
        scene("so-lieu", fps, {
          mediaId: pick.pick("toan-canh"),
          layout: "stat",
          stat: subject.stats[0],
          motion: "still",
        }),
      );
    } else if (subject.partners.length > 0) {
      scenes.push(
        scene("so-lieu", fps, {
          narration: "Những khách hàng đang tin dùng.",
          onScreenText: "Khách hàng của chúng tôi",
          layout: "logo-wall",
          partners: subject.partners.slice(0, 8),
          motion: "still",
        }),
      );
    }

    scenes.push(
      scene("cta", fps, {
        narration: subject.ctaLine || `${subject.name}. Liên hệ ngay hôm nay.`,
        onScreenText: subject.name,
        onScreenSubtext: subject.hotline
          ? `Hotline ${subject.hotline}`
          : subject.website,
        layout: "outro",
        motion: "still",
      }),
    );

    return scenes;
  },
};

/* ------------------ Công thức 3: khoa nghề, bản đầy đủ ------------------ */

const khoaNghe60s: Recipe = {
  id: "khoa-nghe-60s",
  name: "Giới thiệu khoa nghề — 60 giây (bản đầy đủ)",
  description:
    "Dọc 9:16, nhịp thở chậm hơn bản 45 giây. Mỗi thiết bị và mỗi điểm mạnh thành một cảnh riêng, thêm nhịp 'ra trường làm gì', lời cựu sinh viên và cách xét tuyển. Cần hồ sơ có nhiều dữ liệu hơn.",
  kinds: ["khoa", "truong"],
  width: 1080,
  height: 1920,
  fps: 30,
  targetSeconds: 60,
  /**
   * Nhịp gần 1 chứ KHÔNG nới rộng.
   *
   * Sai lầm ban đầu của công thức này là kéo dài từng cảnh để đủ 60 giây.
   * Chuẩn dựng cho video dọc là cảnh 2-4 giây; muốn video dài hơn thì thêm
   * NHỊP, không phải giữ cảnh lâu hơn. Giữ cảnh lâu trên ảnh tĩnh cho ra đúng
   * thứ nằm trong danh sách cấm: "slideshow tĩnh".
   */
  pace: 1.1,
  hooks: ngheHooks,
  promptGuide: khoaNghe45s.promptGuide,

  build(subject, hookId) {
    const fps = this.fps;
    const p = this.pace;
    const pick = new MediaPicker(subject.media);
    const scenes: Scene[] = [];
    const add = (
      role: SceneRole,
      data: Partial<Scene> & { narration?: string },
    ) => scenes.push(scene(role, fps, data, p));

    const hook = this.hooks.find((h) => h.id === hookId) ?? this.hooks[0];
    add("hook", {
      ...hook.build(subject),
      mediaId: pick.pick("hook", "chi-tiet"),
    });

    add("dinh-vi", {
      narration: `${orgName(subject)}${
        subject.parentName ? `, ${subject.parentName}` : ""
      }.`,
      onScreenText: orgName(subject),
      onScreenSubtext: subject.parentName,
      mediaId: pick.pick("toan-canh", "nguoi"),
      motion: "pan-right",
    });

    /**
     * Nhịp VẤN ĐỀ — nhịp mình thiếu ở bản đầu.
     *
     * Cấu trúc quảng cáo chuẩn là năm nhịp: hook → vấn đề/khao khát → giải
     * pháp → bằng chứng → CTA. Bản đầu nhảy thẳng từ hook sang giới thiệu, tức
     * là bỏ mất nhịp làm người xem thấy chuyện này liên quan tới mình.
     */
    add("dinh-vi", {
      narration:
        "Học xong lớp mười hai, bạn phải chọn: bốn năm đại học, hay một cái nghề.",
      onScreenText: "Bốn năm, hay một cái nghề?",
      mediaId: pick.pick("nguoi", "toan-canh"),
      motion: "push-in",
    });

    if (subject.tagline) {
      add("dinh-vi", {
        narration: subject.tagline + ".",
        onScreenText: subject.tagline,
        mediaId: pick.pick("nguoi", "chi-tiet"),
        motion: "push-in",
      });
    }

    if (subject.practiceRatio) {
      add("diem-manh", {
        narration: `Không học chay. ${subject.practiceRatio} thời gian của bạn ở trong xưởng.`,
        onScreenText: subject.practiceRatio,
        onScreenSubtext: "thời gian thực hành",
        mediaId: pick.pick("nguoi", "toan-canh"),
        motion: "push-in",
      });
    }

    /**
     * Thiết bị — nói LỢI ÍCH trước, tên máy sau.
     *
     * Bản đầu đọc thẳng "Bạn học trên máy phay CNC" — đó là tính năng, và tính
     * năng thì người xem mười tám tuổi không hiểu để làm gì. Luật của quảng
     * cáo là lợi ích trước tính năng: nói cái máy đó cho bạn được gì, rồi mới
     * đưa tên máy làm bằng chứng.
     */
    if (subject.equipment.length > 0) {
      add("diem-manh", {
        narration:
          "Ngày đi làm đầu tiên, bạn không phải học lại từ đầu — vì máy ở đây là máy ngoài nhà máy.",
        onScreenText: "Máy thật, không phải mô hình",
        onScreenSubtext: subject.equipment.slice(0, 3).join(" · "),
        mediaId: pick.pick("chi-tiet", "nguoi"),
        motion: "push-in",
      });

      subject.equipment.slice(0, 3).forEach((item, i) => {
        add("diem-manh", {
          narration: i === 0 ? `${item}.` : `${item}.`,
          onScreenText: item,
          mediaId: pick.pick("chi-tiet", "nguoi"),
          motion: i % 2 === 0 ? "pan-left" : "push-in",
        });
      });
    }

    if (subject.duration) {
      add("diem-manh", {
        narration: `${subject.duration}. Ngắn hơn đại học gần hai năm. Và bạn ra trường với một cái nghề trong tay.`,
        onScreenText: subject.duration,
        onScreenSubtext: "là xong chương trình",
        mediaId: pick.pick("nguoi", "chi-tiet"),
        motion: "push-in",
      });
    }

    subject.highlights.slice(0, 3).forEach((h, i) => {
      add("diem-manh", {
        narration: h.detail || h.label,
        onScreenText: h.label,
        mediaId: pick.pick("chi-tiet", "nguoi"),
        motion: i % 2 === 0 ? "pull-out" : "pan-right",
      });
    });

    // "Ra trường làm gì" — một trong bốn câu hỏi lớn nhất của học sinh lớp 12.
    if (subject.careers.length > 0) {
      add("chung-thuc", {
        narration: "Ra trường, bạn làm được những việc này.",
        onScreenText: "Ra trường làm gì",
        layout: "logo-wall",
        partners: subject.careers.slice(0, 8),
        motion: "still",
      });
    }

    if (subject.stats.length > 0) {
      add("so-lieu", {
        mediaId: pick.pick("toan-canh", "chi-tiet"),
        layout: "stat",
        stat: subject.stats[0],
        motion: "still",
      });
    } else if (subject.partners.length > 0) {
      add("so-lieu", {
        narration: "Sinh viên của khoa đang làm việc tại đây.",
        onScreenText: "Nơi sinh viên đang làm việc",
        layout: "logo-wall",
        partners: subject.partners.slice(0, 8),
        motion: "still",
      });
    }

    // Lời cựu sinh viên: cảnh thuyết phục nhất trong video tuyển sinh, vì nó
    // là người thật nói chứ không phải trường tự nói về mình.
    if (subject.testimonial.quote) {
      add("chung-thuc", {
        narration: subject.testimonial.quote,
        onScreenText: subject.testimonial.quote,
        onScreenSubtext: [subject.testimonial.author, subject.testimonial.role]
          .filter(Boolean)
          .join(" — "),
        layout: "quote",
        mediaId: pick.pick("nguoi", "chi-tiet"),
        motion: "still",
      });
    }

    if (subject.tuition) {
      add("diem-manh", {
        narration: `Học phí ${subject.tuition}.`,
        onScreenText: subject.tuition,
        onScreenSubtext: "học phí",
        mediaId: pick.pick("toan-canh", "chi-tiet"),
        motion: "pull-out",
      });
    }

    if (subject.admission) {
      add("diem-manh", {
        narration: subject.admission,
        onScreenText: "Cách đăng ký",
        onScreenSubtext: subject.admission,
        mediaId: pick.pick("nguoi", "toan-canh"),
        motion: "push-in",
      });
    }

    add("cta", {
      narration: subject.ctaLine || `${orgName(subject)}. Tuyển sinh đang mở.`,
      onScreenText: orgName(subject),
      onScreenSubtext: subject.hotline
        ? `Hotline ${subject.hotline}`
        : subject.website,
      layout: "outro",
      motion: "still",
    });

    return scenes;
  },
};

/* ------------- Công thức 4: chuỗi tập nhật ký "N ngày làm X" ------------- */

const seriesHooks: HookOption[] = [
  {
    id: "dem-ngay",
    label: "A — Đếm ngày",
    note: "Số ngày to giữa màn hình. Mặc định, và mạnh nhất: con số tự nó là lời cam kết công khai, người xem quay lại để xem bạn có bỏ cuộc không.",
    build: (s: Subject) => ({
      narration: "",
      onScreenText: `NGÀY ${s.series.day}`,
      onScreenSubtext: `trên ${s.series.totalDays}`,
      motion: "push-in" as const,
    }),
  },
  {
    id: "ket-qua",
    label: "B — Hứa kết quả",
    note: "Mở bằng đích đến. Hợp tập 1 khi chưa ai biết bạn đang làm gì.",
    build: (s: Subject) => ({
      narration: "",
      onScreenText: s.series.title || "100 ngày, làm từ số 0",
      onScreenSubtext: `Ngày ${s.series.day}`,
      motion: "pull-out" as const,
    }),
  },
  {
    id: "viec-hom-nay",
    label: "C — Vào thẳng việc",
    note: "Bỏ qua nghi thức, nói ngay hôm nay làm gì. Hợp các tập giữa chuỗi khi người xem đã quen.",
    build: (s: Subject) => ({
      narration: "",
      onScreenText: s.series.topic || "Hôm nay làm gì",
      onScreenSubtext: `Ngày ${s.series.day}/${s.series.totalDays}`,
      motion: "still" as const,
    }),
  },
];

const seriesNhatKy: Recipe = {
  id: "series-nhat-ky",
  name: "Chuỗi tập nhật ký — 45 giây",
  description:
    'Dọc 9:16 cho chuỗi kiểu "100 ngày xây kênh TikTok". Cấu trúc: đếm ngày → việc hôm nay → bài học → nhử tập sau. Người xem theo dõi TIẾN TRÌNH, không theo dõi đối tượng.',
  kinds: ["series"],
  width: 1080,
  height: 1920,
  fps: 30,
  targetSeconds: 45,
  pace: 1,
  hooks: seriesHooks,
  promptGuide: `Đây là một tập trong chuỗi nhật ký công khai. Người xem theo dõi TIẾN TRÌNH của bạn, không phải sản phẩm của bạn.

BỐN LUẬT CỦA THỂ LOẠI NÀY:

1. MỘT bài học mỗi tập. Nhồi ba bài học vào bốn mươi lăm giây là người xem không nhớ được gì. Thà nói kỹ một điều.

2. Nói THẤT BẠI, đừng chỉ nói thành công. Nhật ký toàn thắng lợi không ai tin và không ai theo. Chỗ bạn làm sai mới là chỗ người ta học được và thấy mình trong đó.

3. CỤ THỂ, có con số và tên thật. "Tôi cải thiện nội dung" là rỗng. "Tôi viết lại hook ba lần, bản thứ ba giữ người xem gấp đôi" mới là nhật ký.

4. Kết bằng CÂU NHỬ cho tập sau, không phải lời chào. Đây là cơ chế duy nhất kéo người xem quay lại ngày mai.

XƯNG HÔ: "tôi" — đây là nhật ký cá nhân, không phải quảng cáo. Không dùng "chúng tôi", không dùng giọng thương hiệu.

TRÁNH: "hành trình", "bứt phá", "chinh phục", "bí quyết", "5 điều bạn cần biết". Sáo rỗng và ai cũng viết thế.`,

  build(subject, hookId) {
    const fps = this.fps;
    const p = this.pace;
    const pick = new MediaPicker(subject.media);
    const scenes: Scene[] = [];
    const S = subject.series;
    const add = (
      role: SceneRole,
      data: Partial<Scene> & { narration?: string },
    ) => scenes.push(scene(role, fps, data, p));

    const hook = this.hooks.find((h) => h.id === hookId) ?? this.hooks[0];
    add("hook", { ...hook.build(subject), mediaId: pick.pick("hook", "chi-tiet") });

    if (S.topic) {
      add("dinh-vi", {
        narration: `Hôm nay: ${S.topic.toLowerCase()}.`,
        onScreenText: S.topic,
        onScreenSubtext: S.title,
        mediaId: pick.pick("toan-canh", "chi-tiet"),
        motion: "pan-right",
      });
    }

    // Mỗi việc một cảnh — nhật ký sống ở chi tiết cụ thể, không ở tổng kết.
    S.actions.slice(0, 4).forEach((action, i) => {
      add("diem-manh", {
        narration: action,
        onScreenText: `${i + 1}`,
        onScreenSubtext: action.length <= 40 ? action : "",
        mediaId: pick.pick("chi-tiet", "nguoi"),
        motion: i % 2 === 0 ? "push-in" : "pan-left",
      });
    });

    // Số liệu tiến trình: chỉ hiện khi có thật.
    if (S.metric) {
      add("so-lieu", {
        narration: "",
        onScreenText: S.metric,
        onScreenSubtext: S.metricLabel,
        mediaId: pick.pick("toan-canh"),
        motion: "still",
      });
    }

    // Cảnh có giá trị nhất của cả tập.
    if (S.lesson) {
      add("chung-thuc", {
        narration: S.lesson,
        onScreenText: "Bài học hôm nay",
        onScreenSubtext: S.lesson.length <= 60 ? S.lesson : "",
        layout: "quote",
        mediaId: pick.pick("nguoi", "chi-tiet"),
        motion: "still",
      });
    }

    /**
     * Câu nhử — cơ chế giữ người xem duy nhất của thể loại này.
     *
     * Video giới thiệu kết bằng hotline. Nhật ký kết bằng một câu hở, vì mục
     * tiêu không phải gọi điện mà là quay lại vào ngày mai.
     */
    if (S.tomorrow) {
      add("cta", {
        narration: `Ngày mai: ${S.tomorrow.toLowerCase()}`,
        onScreenText: `Ngày ${S.day + 1}`,
        onScreenSubtext: S.tomorrow,
        mediaId: pick.pick("chi-tiet", "toan-canh"),
        motion: "push-in",
      });
    }

    add("cta", {
      narration:
        subject.ctaLine || "Theo dõi để xem tôi có đi hết một trăm ngày không.",
      onScreenText: S.title || subject.name,
      onScreenSubtext: `Ngày ${S.day}/${S.totalDays}`,
      layout: "outro",
      motion: "still",
    });

    return scenes;
  },
};

export const RECIPES: Recipe[] = [
  khoaNghe60s,
  khoaNghe45s,
  doanhNghiep45s,
  seriesNhatKy,
];

/**
 * Hạ chuyển động camera khi ảnh không đủ lớn cho khung dọc.
 *
 * Ảnh ngang cắt về 9:16 mất phần lớn chiều rộng, nên thứ quyết định không phải
 * kích thước ảnh mà là MỨC PHÓNG cần để phủ kín khung. Phóng càng nhiều thì
 * chuyển động camera càng lộ răng cưa và nhấp nháy — ảnh nhỏ mà vẫn lia là
 * cách nhanh nhất để video trông rẻ tiền.
 *
 * Ảnh 1280×720 cần phóng hơn ba lần cho khung 1080×1920. Ở mức đó, đứng yên
 * luôn đẹp hơn mọi chuyển động.
 */
export function guardMotionForResolution(
  scenes: Scene[],
  media: MediaAsset[],
  outWidth: number,
  outHeight: number,
): Scene[] {
  const byId = new Map(media.map((m) => [m.id, m]));
  const BASE = 1.14; // ảnh được phóng sẵn 14% ở chế độ phủ kín

  return scenes.map((scene) => {
    const asset = scene.mediaId ? byId.get(scene.mediaId) : undefined;
    if (!asset || !asset.width || !asset.height) return scene;

    const coverScale =
      Math.max(outHeight / asset.height, outWidth / asset.width) * BASE;

    if (coverScale <= 1.5) {
      // Đủ lớn để phủ kín khung mà không nhoè. Chỉ hạ dolly xuống push-in khi
      // biên dư hẹp — dolly xoay ảnh nên ăn thêm mép.
      if (
        coverScale > 1.2 &&
        (scene.motion === "dolly-in" || scene.motion === "dolly-out")
      )
        return { ...scene, motion: "push-in" as const };
      return scene;
    }

    /**
     * Ảnh không đủ lớn để phủ kín → hiển thị theo chiều ngang khung, nền lấp
     * bằng chính ảnh làm mờ. Lúc này mức phóng chỉ còn phụ thuộc bề ngang, và
     * ảnh 1280px rộng thực ra được THU NHỎ về 1080 — sắc nét hơn hẳn.
     *
     * Vì hết phóng quá cỡ nên chuyển động camera dùng lại được. Chỉ ảnh thực
     * sự bé (dưới ~900px ngang) mới phải đứng yên.
     */
    const containScale = outWidth / asset.width;
    if (containScale > 1.2) return { ...scene, motion: "still" as const };

    // Dolly cần phối cảnh trên ảnh phủ kín; ở chế độ lấp nền thì hạ về phẳng.
    if (scene.motion === "dolly-in") return { ...scene, motion: "push-in" as const };
    if (scene.motion === "dolly-out") return { ...scene, motion: "pull-out" as const };
    return scene;
  });
}

export function getRecipe(id: string): Recipe | undefined {
  return RECIPES.find((r) => r.id === id);
}

export function recipesForKind(kind: SubjectKind): Recipe[] {
  return RECIPES.filter((r) => r.kinds.includes(kind));
}
