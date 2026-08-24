import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT_FAMILY } from "../theme";

/**
 * Nền đồ hoạ cho cảnh KHÔNG có ảnh.
 *
 * Trước đây cảnh thiếu ảnh rơi về một dải màu gradient phẳng — và người xem
 * đọc ra ngay đó là chỗ đáng lẽ phải có ảnh. Một cảnh trống nhìn như lỗi, dù
 * chữ trên đó có hay đến đâu.
 *
 * Bộ này biến cảnh thiếu ảnh thành cảnh CÓ CHỦ ĐÍCH: hình học chuyển động
 * chậm, chữ bóng khổng lồ, lưới trôi. Nhiều video short-form chất lượng cao
 * vốn thuần chữ và đồ hoạ — không có ảnh không phải là thiếu, chỉ là một ngôn
 * ngữ hình khác.
 *
 * Biến thể được chọn theo chỉ số cảnh nên cùng một video sẽ không lặp lại hai
 * cảnh giống nhau liền kề, mà vẫn tất định — render lại cho kết quả y hệt.
 */

const EASE = Easing.bezier(0.33, 0, 0.18, 1);

export type GraphicVariant = "luoi" | "so-bong" | "vet-quet" | "khoi-mau" | "hat";

/** Sáu cảnh liên tiếp thiếu ảnh vẫn ra sáu nền khác nhau. */
export function pickVariant(index: number): GraphicVariant {
  const order: GraphicVariant[] = ["luoi", "so-bong", "khoi-mau", "vet-quet", "hat"];
  return order[index % order.length];
}

export const GraphicBackdrop: React.FC<{
  variant: GraphicVariant;
  primary: string;
  accent: string;
  durationInFrames: number;
  /** Chữ bóng khổng lồ ở nền — thường là số hoặc một từ ngắn. */
  ghost?: string;
}> = ({ variant, primary, accent, durationInFrames, ghost }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();

  const p = interpolate(frame, [0, Math.max(durationInFrames - 1, 1)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE,
  });

  const base = (
    <AbsoluteFill
      style={{
        background: `linear-gradient(158deg, ${primary} 0%, #06080E 78%)`,
      }}
    />
  );

  if (variant === "luoi") {
    // Lưới trôi chéo — gợi bản vẽ kỹ thuật, hợp nội dung nghề và công nghệ.
    const shift = interpolate(p, [0, 1], [0, 90]);
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {base}
        <AbsoluteFill
          style={{
            backgroundImage: `
              linear-gradient(${accent}22 1px, transparent 1px),
              linear-gradient(90deg, ${accent}22 1px, transparent 1px)`,
            backgroundSize: "120px 120px",
            transform: `translate(${-shift}px, ${shift * 0.6}px) rotate(-8deg) scale(1.5)`,
            opacity: 0.55,
          }}
        />
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 30% 25%, ${accent}18 0%, transparent 55%)`,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (variant === "so-bong" && ghost) {
    // Chữ bóng cực lớn chạy chậm qua khung — lấp đầy mà không tranh chấp với
    // chữ chính vì độ tương phản rất thấp.
    const x = interpolate(p, [0, 1], [8, -14]);
    const scale = interpolate(p, [0, 1], [1, 1.1]);
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {base}
        <AbsoluteFill
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              fontFamily: FONT_FAMILY,
              fontSize: Math.min(width * 0.95, 1000),
              fontWeight: 800,
              letterSpacing: -30,
              color: "#FFFFFF",
              opacity: 0.07,
              whiteSpace: "nowrap",
              transform: `translateX(${x}%) scale(${scale})`,
              lineHeight: 1,
            }}
          >
            {ghost}
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (variant === "khoi-mau") {
    // Khối màu nhấn trượt lên — mỏ neo thị giác mạnh, dùng cho cảnh tuyên bố.
    const y = interpolate(p, [0, 1], [height * 0.62, height * 0.5]);
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {base}
        <AbsoluteFill
          style={{
            top: y,
            background: `linear-gradient(180deg, ${accent}26 0%, transparent 70%)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            top: y,
            width: width * 0.34,
            height: 12,
            backgroundColor: accent,
            opacity: 0.9,
          }}
        />
      </AbsoluteFill>
    );
  }

  if (variant === "vet-quet") {
    // Ba vệt sáng quét chéo, lệch pha nhau.
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {base}
        {[0, 1, 2].map((i) => {
          const local = Math.min(Math.max(p * 1.4 - i * 0.18, 0), 1);
          const x = interpolate(local, [0, 1], [-width * 0.7, width * 0.9]);
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                top: height * (0.18 + i * 0.22),
                left: x,
                width: width * 0.9,
                height: 3 + i * 2,
                background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
                opacity: 0.35 - i * 0.07,
                transform: "rotate(-14deg)",
              }}
            />
          );
        })}
      </AbsoluteFill>
    );
  }

  // "hat" — chấm sáng trôi lên, êm và trung tính, hợp cảnh trầm.
  const dots = React.useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        x: ((i * 61) % 100) / 100,
        y: ((i * 37) % 100) / 100,
        r: 3 + ((i * 13) % 7),
        s: 0.4 + ((i * 7) % 10) / 14,
      })),
    [],
  );

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {base}
      {dots.map((d, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: d.x * width,
            top: (d.y - p * d.s * 0.35) * height,
            width: d.r,
            height: d.r,
            borderRadius: 99,
            backgroundColor: i % 4 === 0 ? accent : "#FFFFFF",
            opacity: i % 4 === 0 ? 0.5 : 0.18,
          }}
        />
      ))}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse at 70% 80%, ${accent}14 0%, transparent 60%)`,
        }}
      />
    </AbsoluteFill>
  );
};
