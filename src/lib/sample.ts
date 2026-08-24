import type { Subject } from "./types";

/**
 * Hồ sơ mẫu — Khoa Cơ khí của một trường cao đẳng xây dựng.
 *
 * Lưu ý phần `stats`: cố ý để RỖNG. Video tuyển sinh thật, người xem là học
 * sinh 18 tuổi và phụ huynh đang ra quyết định về tiền bạc và tương lai — tỉ lệ
 * việc làm và mức lương phải do trường cung cấp, không được bịa. Khi chưa có
 * số, hệ thống tự chuyển sang cảnh logo doanh nghiệp: cụ thể, kiểm chứng được,
 * và thuyết phục không kém.
 */
export function sampleSubject(id: string): Subject {
  const now = new Date().toISOString();
  return {
    id,
    kind: "khoa",
    name: "Cơ khí",
    parentName: "Trường Cao đẳng Xây dựng số 1",
    tagline: "Học một cái nghề, không phải một cái bằng",
    duration: "2,5 năm",
    practiceRatio: "70%",
    equipment: ["Máy CNC", "Máy tiện", "Máy phay", "Máy hàn"],
    highlights: [
      {
        label: "Chạm máy từ học kỳ đầu",
        detail:
          "Bạn vào xưởng ngay từ học kỳ đầu tiên, không phải đợi hết năm nhất.",
      },
      {
        label: "Học phí thấp hơn đại học",
        detail: "Chi phí cả khoá thấp hơn đáng kể so với bốn năm đại học.",
      },
    ],
    stats: [],
    partners: [
      "Thaco",
      "Vinfast",
      "Doosan Vina",
      "Hoà Phát",
      "Trường Hải",
      "Samsung Việt Nam",
    ],
    careers: [
      "Vận hành máy CNC",
      "Lập trình gia công CNC",
      "Thợ tiện, phay, bào",
      "Kỹ thuật viên chế tạo",
    ],
    admission: "Xét hồ sơ, không thi tuyển. Tuyển sinh nhiều đợt trong năm.",
    tuition: "",
    // Để trống: lời cựu sinh viên phải là lời có thật, không viết thay.
    testimonial: { quote: "", author: "", role: "" },
    ctaLine: "Khoa Cơ khí. Tuyển sinh đang mở.",
    hotline: "0123 456 789",
    website: "caodangxaydung1.edu.vn",
    brand: {
      primary: "#0B3D91",
      accent: "#F2A104",
      logoUrl: "",
    },
    series: {
      title: "",
      greeting: "",
      signoff: "",
      hostName: "",
      totalDays: 100,
      day: 1,
      topic: "",
      actions: [],
      lesson: "",
      tomorrow: "",
      metric: "",
      metricLabel: "",
    },
    voiceName: "Kore",
    media: [],
    createdAt: now,
    updatedAt: now,
  };
}
