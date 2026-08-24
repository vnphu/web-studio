/**
 * Hằng số hình ảnh dùng chung cho mọi công thức.
 *
 * Để ở một chỗ để 50 video ra lò trông như cùng một hãng làm.
 */

export const FONT_FAMILY = "'Be Vietnam Pro', system-ui, sans-serif";

export type SafeArea = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

/**
 * Vùng an toàn cho video dọc 9:16.
 *
 * TikTok, Reels và Shorts đều phủ giao diện của nền tảng lên video: nút bấm ở
 * cột phải, caption và thanh tiến trình ở dưới, tên tài khoản ở trên. Chữ rơi
 * vào những vùng này sẽ bị che mất — đây là lỗi phổ biến nhất của video dựng
 * bằng template và cũng là lỗi không thể sửa sau khi đã xuất bản.
 */
export const SAFE: SafeArea = {
  top: 0.1,
  bottom: 0.24,
  left: 0.06,
  right: 0.2,
};

/**
 * Vùng an toàn cho video ngang 16:9 — YouTube, LinkedIn, màn hình hội thảo.
 *
 * Con số khác hẳn bản dọc, và khác vì lý do khác chứ không phải vì khung xoay:
 *
 * Bản dọc chừa 24% dưới và 20% phải để né NÚT BẤM của nền tảng. Khung ngang
 * không có mấy thứ đó — YouTube chỉ phủ thanh tiến trình mỏng ở đáy và bảng
 * thời lượng ở góc. Bê nguyên số của bản dọc sang là tự ném đi một phần tư
 * khung hình rồi dồn chữ vào góc trái dưới.
 *
 * Nhưng lề phải vẫn phải RỘNG, và đây mới là chỗ dễ làm sai: khung ngang rộng
 * 1920, thả chữ chạy hết bề ngang thì mỗi dòng dài gấp đôi bản dọc. Mắt đọc
 * dòng dài phải quét ngang, và ở tốc độ một cảnh năm giây thì không kịp. Lề
 * phải 30% giữ dòng chữ ở độ dài đọc được, đồng thời chừa lại khoảng trống bên
 * phải cho chủ thể trong hình.
 */
export const SAFE_LANDSCAPE: SafeArea = {
  top: 0.07,
  bottom: 0.1,
  left: 0.07,
  right: 0.3,
};

/** Khổ nào thì lấy vùng an toàn của khổ đó. */
export function safeFor(width: number, height: number): SafeArea {
  return width > height ? SAFE_LANDSCAPE : SAFE;
}

/**
 * Hệ số cỡ chữ theo khổ hình.
 *
 * Thang chữ bên dưới được cân cho khung dọc 1080×1920. Bê nguyên sang khung
 * ngang 1920×1080 thì cùng con số 84px chiếm 7,8% chiều cao thay vì 4,4% —
 * chữ nặng gấp đôi so với hình, và khung trông như một tấm áp phích chứ không
 * như một cảnh phim.
 *
 * Neo vào CHIỀU CAO chứ không vào chiều rộng: chữ cao bao nhiêu so với khung
 * mới là thứ mắt đọc ra, còn khung rộng thêm chỉ cho chữ thêm chỗ nằm.
 */
export function typeScaleFor(width: number, height: number): number {
  return width > height ? 0.72 : 1;
}

export const COLORS = {
  ink: "#0A0A0B",
  paper: "#FFFFFF",
  scrim: "rgba(6, 8, 14, 0.78)",
} as const;

/**
 * Thang chữ.
 *
 * Nhẹ tay hơn hẳn bản trước: 108px đậm 800 ở mọi cảnh là ngôn ngữ của quảng cáo
 * giảm giá, không phải của phim. Chữ trong phim nhỏ, thưa, và nhường chỗ cho
 * hình — sức nặng đến từ khoảng trống quanh nó chứ không từ kích thước.
 */
export const TYPE = {
  /**
   * Dòng nhãn nhỏ phía trên câu chính.
   *
   * Viết hoa, giãn chữ rộng. Đây là chi tiết rẻ nhất và hiệu quả nhất để một
   * khung hình trông có người thiết kế: mắt nhận ngữ cảnh trước, nên câu chính
   * được phép ngắn lại.
   */
  kicker: {
    fontSize: 27,
    fontWeight: 700,
    letterSpacing: 4.2,
    lineHeight: 1.2,
  },
  /** Chữ lớn trên màn hình — không phải phụ đề. */
  display: {
    fontSize: 84,
    fontWeight: 700,
    lineHeight: 1.08,
    letterSpacing: -1.8,
  },
  displaySmall: {
    fontSize: 66,
    fontWeight: 700,
    lineHeight: 1.12,
    letterSpacing: -1.2,
  },
  /** Dòng phụ dưới chữ lớn */
  sub: {
    fontSize: 38,
    fontWeight: 500,
    lineHeight: 1.3,
    letterSpacing: -0.2,
  },
  /** Con số trong cảnh số liệu */
  stat: {
    fontSize: 232,
    fontWeight: 700,
    lineHeight: 0.94,
    letterSpacing: -8,
  },
  chip: {
    fontSize: 31,
    fontWeight: 600,
    letterSpacing: -0.2,
  },
  /** Phụ đề chạy theo lời đọc. */
  caption: {
    fontSize: 38,
    fontWeight: 600,
    lineHeight: 1.3,
    letterSpacing: -0.2,
  },
} as const;

/** Cỡ chữ tự co lại khi câu dài, để không bao giờ tràn khung. */
export function fitDisplaySize(text: string): number {
  const n = text.length;
  if (n <= 12) return TYPE.display.fontSize;
  if (n <= 20) return 76;
  if (n <= 30) return 66;
  if (n <= 44) return 56;
  return 48;
}
