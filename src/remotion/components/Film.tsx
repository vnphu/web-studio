import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { GRAIN_TILE, GRAIN_URL, LOOK_SPECS, grainOffset } from "../look";
import { FONT_FAMILY, safeFor, TYPE, typeScaleFor } from "../theme";
import type { Look } from "@/lib/types";

/**
 * Mỏ neo thương hiệu, hiện suốt video ở mép trên.
 *
 * Một dấu nhỏ nhưng đổi hẳn cách đọc khung hình: có nó thì mỗi cảnh là một
 * trang trong cùng một ấn phẩm; không có thì mỗi cảnh là một tấm ảnh rời có chữ
 * đè lên. Đây là chênh lệch giữa "ghép ảnh" và "bản dựng có thiết kế", và nó
 * tốn đúng hai chục dòng.
 *
 * Đặt ngoài vòng lặp cảnh nên nó KHÔNG nhấp nháy ở mỗi nhát cắt.
 */
export const BrandMark: React.FC<{ text: string; accent: string }> = ({
  text,
  accent,
}) => {
  const { width, height } = useVideoConfig();
  const SAFE = safeFor(width, height);
  const k = typeScaleFor(width, height);
  if (!text) return null;

  return (
    <div
      style={{
        position: "absolute",
        top: height * SAFE.top * 0.62,
        left: width * SAFE.left,
        right: width * SAFE.right,
        display: "flex",
        alignItems: "center",
        gap: 12,
        pointerEvents: "none",
      }}
    >
      <div style={{ width: 10, height: 10, backgroundColor: accent }} />
      <div
        style={{
          fontFamily: FONT_FAMILY,
          fontSize: 22 * k,
          fontWeight: TYPE.kicker.fontWeight,
          letterSpacing: 3.4 * k,
          textTransform: "uppercase",
          color: "rgba(255,255,255,0.62)",
          textShadow: "0 2px 14px rgba(0,0,0,0.85)",
        }}
      >
        {text}
      </div>
      <div
        style={{
          flex: 1,
          height: 1,
          backgroundColor: "rgba(255,255,255,0.18)",
        }}
      />
    </div>
  );
};

/**
 * Lớp phim phủ lên toàn khung.
 *
 * Đặt MỘT lần ở ngoài cùng của video, không đặt trong từng cảnh: hạt phim và
 * tối góc phải liên tục qua các nhát cắt. Nếu mỗi cảnh tự sinh hạt riêng thì
 * mỗi lần cắt cảnh hạt lại nhảy sang một hoa văn khác, và mắt bắt được ngay.
 */
export type GrainSegment = { from: number; to: number; amount: number };

export const FilmOverlay: React.FC<{
  look: Look;
  /**
   * Cường độ hạt theo từng đoạn thời gian.
   *
   * Hạt phim là kết cấu khi nó nằm trên ảnh chụp thật — nó hoà vào nhiễu vốn có
   * của cảm biến. Nhưng rải cùng lượng đó lên một cảnh thuần chữ, nền phẳng,
   * thì không còn gì để hoà vào: mắt đọc ra một lớp lấm tấm nhảy loạn trên nền
   * sạch, và đó là cảm giác "chớp chớp" chứ không phải cảm giác phim.
   *
   * Chỉ BIÊN ĐỘ đổi theo cảnh, HOA VĂN vẫn liên tục — nên qua nhát cắt hạt
   * không nhảy sang một kiểu nhiễu khác, thứ mà mắt bắt được ngay.
   */
  texture?: GrainSegment[];
  /**
   * Công tắc hạt phim của cả bản dựng.
   *
   * Tắt thì tối góc và chỉnh màu vẫn còn — đó là chủ ý. Ba lớp kia sửa MÀU và
   * đứng yên qua thời gian; chỉ hạt mới đổi theo từng khung hình, nên chỉ hạt
   * mới gây chớp nháy. Tắt cả bộ lọc phim để chữa chớp nháy là ném đi thứ đang
   * nối các nguồn hình rời rạc thành một bộ.
   */
  grain?: boolean;
}> = ({ look, texture, grain: grainOn = true }) => {
  const spec = LOOK_SPECS[look];
  const frame = useCurrentFrame();
  const { x, y } = grainOffset(frame);

  const amount =
    texture?.find((seg) => frame >= seg.from && frame < seg.to)?.amount ?? 1;
  const grain = grainOn ? spec.grain * amount : 0;

  return (
    <>
      {/* Tối góc — dồn mắt vào giữa và giấu rìa ảnh lộn xộn. */}
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          background: `radial-gradient(ellipse 78% 62% at 50% 44%, rgba(0,0,0,0) 40%, rgba(0,0,0,${
            spec.vignette * 0.55
          }) 78%, rgba(0,0,0,${spec.vignette}) 100%)`,
        }}
      />

      {/* Hạt phim. */}
      {grain > 0.004 ? (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: grain,
            mixBlendMode: "overlay",
            backgroundImage: GRAIN_URL,
            backgroundRepeat: "repeat",
            backgroundSize: `${GRAIN_TILE}px ${GRAIN_TILE}px`,
            backgroundPosition: `${x}px ${y}px`,
          }}
        />
      ) : null}
    </>
  );
};

/**
 * Chỉnh màu cho một khối hình (ảnh hoặc clip).
 *
 * Hai lớp phủ blend "soft-light" là cách rẻ nhất để có tương phản màu bổ túc mà
 * không cần LUT: soft-light đẩy màu vào vùng tối và vùng sáng theo tỉ lệ độ
 * sáng sẵn có, nên vùng trung tính gần như không đổi — đúng cách một bảng màu
 * phim hoạt động, khác hẳn việc phủ một màu phẳng lên tất cả.
 */
export const Grade: React.FC<{ look: Look }> = ({ look }) => {
  const spec = LOOK_SPECS[look];
  return (
    <>
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          mixBlendMode: "soft-light",
          background: `linear-gradient(to top, ${spec.shadowTint} 0%, rgba(0,0,0,0) 55%)`,
        }}
      />
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          mixBlendMode: "soft-light",
          background: `linear-gradient(to bottom, ${spec.highlightTint} 0%, rgba(0,0,0,0) 60%)`,
        }}
      />
    </>
  );
};

/**
 * Lớp phủ tối để chữ trắng luôn đọc được, bất kể ảnh nền sáng hay tối.
 *
 * Không phải gradient tuyến tính đều: dốc mạnh ở dưới nơi có chữ, gần như trong
 * suốt ở khoảng giữa nơi có chủ thể, và tối nhẹ trở lại ở trên đỉnh để khung
 * không bị "hở nóc".
 */
export const Scrim: React.FC<{ strength?: number }> = ({ strength = 1 }) => (
  <AbsoluteFill
    style={{
      pointerEvents: "none",
      background: `linear-gradient(
        to top,
        rgba(6,8,14,${0.92 * strength}) 0%,
        rgba(6,8,14,${0.7 * strength}) 26%,
        rgba(6,8,14,${0.08 * strength}) 58%,
        rgba(6,8,14,${0.3 * strength}) 100%
      )`,
    }}
  />
);
