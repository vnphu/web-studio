import type { Look } from "@/lib/types";

/**
 * Lớp "phim" — thứ biến ảnh tư liệu thành cảnh quay.
 *
 * Ảnh chụp bằng điện thoại trong xưởng có ba vấn đề mà không phép chuyển động
 * nào chữa được: mỗi tấm một nhiệt độ màu, vùng sáng cháy phẳng lì, và không có
 * kết cấu. Ken Burns đắp lên đó chỉ cho ra album ảnh biết cựa quậy.
 *
 * Bốn lớp dưới đây chữa đúng ba vấn đề đó:
 *
 *   1. Chỉnh màu  — kéo mọi nguồn ảnh về cùng một tông
 *   2. Quầng sáng — vùng cháy sáng loang nhẹ ra, đúng cách phim nhựa phản ứng
 *   3. Tối góc    — dồn mắt vào giữa, giấu rìa ảnh lộn xộn
 *   4. Hạt phim   — kết cấu; cũng che luôn dải màu bệt của ảnh nén JPEG
 *
 * BA LỚP ĐẦU ÁP CHO MỌI CẢNH, kể cả nền đồ hoạ và clip AI. Áp chọn lọc là hỏng:
 * chúng là thứ nối các nguồn hình khác nhau thành một bộ, nên hở ra một cảnh
 * không có là mắt đọc ngay ra "ghép từ nhiều chỗ".
 *
 * Một ngoại lệ duy nhất, và nó có lý do chứ không phải sót: nền đồ hoạ nhận hai
 * lớp phủ bóng/sáng nhưng KHÔNG nhận `filter`. Chỉnh màu tồn tại để hoà những
 * tấm ảnh chụp ở bốn thời điểm khác nhau về cùng một tông; nền đồ hoạ được vẽ
 * từ màu thương hiệu nên vốn đã đúng tông, còn `saturate(0.84)` thì sẽ kéo lệch
 * đúng cái màu ấy. Xem chỗ gọi `Grade` trong components/Scene.tsx.
 *
 * HẠT PHIM THÌ KHÔNG. Nó khác về bản chất: ba lớp kia sửa MÀU, còn hạt thêm
 * NHIỄU. Trên ảnh chụp thật, nhiễu thêm vào hoà với nhiễu sẵn có của cảm biến
 * nên đọc ra là kết cấu. Trên một cảnh thuần chữ nền phẳng thì không có gì để
 * hoà, và cùng lượng hạt đó thành lấm tấm nhảy loạn trên nền sạch — người xem
 * gọi đúng tên nó là "chớp chớp". Vì vậy biên độ hạt đi theo từng cảnh
 * (xem `texture` trong FilmOverlay), còn hoa văn thì vẫn liên tục qua nhát cắt.
 */

export type LookSpec = {
  /** Chuỗi filter CSS áp thẳng lên ảnh/clip. */
  filter: string;
  /** Màu phủ vùng tối, blend "soft-light". */
  shadowTint: string;
  /** Màu phủ vùng sáng, blend "soft-light". */
  highlightTint: string;
  /** Độ mạnh quầng sáng, 0 = tắt. */
  bloom: number;
  /** Độ mạnh hạt phim, 0 = tắt. */
  grain: number;
  /** Độ tối bốn góc. */
  vignette: number;
  /** Màu nền của khung khi ảnh không phủ kín — nền cửa sổ phim. */
  field: string;
};

export const LOOK_SPECS: Record<Look, LookSpec> = {
  /**
   * Thép — bóng ngả lục lam, vùng sáng ngả hổ phách.
   *
   * Đây là tương phản màu bổ túc kinh điển của phim công nghiệp, và nó có lý do
   * vật lý ở đây: xưởng cơ khí toàn kim loại xám và đèn huỳnh quang xanh lá.
   * Đẩy bóng về lam và kéo vùng sáng về hổ phách vừa tách được chủ thể khỏi
   * nền, vừa làm da người ấm lên — thứ mà đèn huỳnh quang lấy mất.
   */
  thep: {
    // Tương phản và giảm bão hoà mạnh tay hơn bản đầu. Bản đầu chỉnh quá dè
    // dặt nên ảnh vẫn giữ nguyên vẻ ảnh chụp điện thoại: màu bệt, xanh huỳnh
    // quang, không ai đụng vào. Một bộ màu chỉ đọc ra là "có xử lý" khi nó đủ
    // rõ để mắt thấy — chỉnh nhẹ tới mức không nhận ra thì bằng không chỉnh.
    filter: "contrast(1.2) saturate(0.84) brightness(1.02)",
    shadowTint: "rgba(24, 78, 104, 0.46)",
    highlightTint: "rgba(255, 172, 88, 0.32)",
    bloom: 0.24,
    grain: 0.05,
    vignette: 0.58,
    field: "#070A0E",
  },
  am: {
    filter: "contrast(1.14) saturate(1.02) brightness(1.03)",
    shadowTint: "rgba(80, 46, 26, 0.38)",
    highlightTint: "rgba(255, 196, 126, 0.34)",
    bloom: 0.26,
    grain: 0.045,
    vignette: 0.5,
    field: "#0C0805",
  },
  tram: {
    filter: "contrast(1.04) saturate(0.66) brightness(1.05)",
    shadowTint: "rgba(56, 62, 72, 0.44)",
    highlightTint: "rgba(228, 218, 200, 0.24)",
    bloom: 0.14,
    grain: 0.06,
    vignette: 0.46,
    field: "#0A0A0C",
  },
  /**
   * Mộc — tắt sạch cả bốn lớp.
   *
   * Đây là lối thoát cho ba trường hợp mà bộ màu phim làm hại nhiều hơn làm
   * lợi: nguồn hình vốn đã đồng nhất (ảnh sinh cùng một lượt, cùng một bảng
   * màu), thương hiệu có màu riêng và không muốn bị kéo lệch, hoặc đơn giản là
   * người dựng muốn thấy đúng thứ mình đưa vào.
   *
   * Làm thành một MỤC trong bảng thay vì một công tắc riêng, vì đó đã là cách
   * bộ màu vận hành: một lựa chọn áp cho cả video. Thêm công tắc thứ hai bên
   * cạnh ba bộ màu sẽ đẻ ra những tổ hợp vô nghĩa như "thép nhưng tắt hết".
   *
   * `field` vẫn phải là một màu tối chứ không phải đen tuyệt đối — đây là nền
   * quanh ảnh khi ảnh nằm trong cửa sổ phim, và đen tuyệt đối làm mép ảnh cắt
   * ra như dán lên giấy.
   */
  moc: {
    filter: "none",
    shadowTint: "rgba(0, 0, 0, 0)",
    highlightTint: "rgba(0, 0, 0, 0)",
    bloom: 0,
    grain: 0,
    vignette: 0,
    field: "#0B0C0E",
  },
};

/**
 * Hạt phim.
 *
 * Sinh bằng feTurbulence của SVG nhúng thẳng vào CSS dưới dạng data URI. Trình
 * duyệt rasterise ảnh này ĐÚNG MỘT LẦN rồi lát nền — nên chi phí không đổi dù
 * video dài bao nhiêu. Cách hiển nhiên hơn là đặt bộ lọc turbulence lên cả
 * khung và đổi seed mỗi khung hình, nhưng như thế là bắt trình duyệt sinh lại
 * nhiễu 1920×1080 ba mươi lần mỗi giây, và thời gian render sẽ tăng gấp nhiều
 * lần.
 *
 * Hạt phải NHẢY từng khung. Hạt đứng yên trông như vết bẩn trên ống kính chứ
 * không như phim — chuyển động là toàn bộ điểm của nó.
 */
export const GRAIN_TILE = 200;

export const GRAIN_URL =
  `url("data:image/svg+xml;utf8,` +
  `<svg xmlns='http://www.w3.org/2000/svg' width='${GRAIN_TILE}' height='${GRAIN_TILE}'>` +
  `<filter id='g'>` +
  // Tần số thấp = hạt cụm to. Hạt mịn li ti đọc ra là NHIỄU SỐ và nhấp nháy rất
  // rõ khi đổi mỗi khung; hạt cụm to hơn đọc ra là kết cấu phim và mắt chấp nhận
  // nó chuyển động.
  `<feTurbulence type='fractalNoise' baseFrequency='0.62' numOctaves='2' stitchTiles='stitch'/>` +
  `<feColorMatrix type='saturate' values='0'/>` +
  `</filter>` +
  `<rect width='100%25' height='100%25' filter='url(%23g)'/>` +
  `</svg>")`;

/**
 * Vị trí lát hạt cho một khung hình.
 *
 * Hai số nguyên tố khác nhau để hai trục không bao giờ lặp cùng lúc — nếu lặp
 * thì mắt bắt được chu kỳ và hạt trông như hoa văn.
 */
export function grainOffset(frame: number): { x: number; y: number } {
  return {
    x: (frame * 137) % GRAIN_TILE,
    y: (frame * 89) % GRAIN_TILE,
  };
}
