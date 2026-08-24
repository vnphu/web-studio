import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT_FAMILY, TYPE, fitDisplaySize, typeScaleFor } from "../theme";

/**
 * Hệ số cỡ chữ của khung hình đang dựng.
 *
 * Gom vào một hook thay vì truyền một prop `scale` xuyên qua bảy component:
 * mọi component ở đây vốn đã nằm trong ngữ cảnh Remotion, nên chúng tự hỏi được
 * khung hình bao nhiêu. Quan trọng hơn, gom lại thì không thể sót — sót một chỗ
 * là cỡ chữ ở đó lệch khỏi cả bộ, và đó đúng là loại lỗi chỉ lộ ra khi đã render.
 */
const useTypeScale = () => {
  const { width, height } = useVideoConfig();
  return typeScaleFor(width, height);
};

/**
 * Chữ động.
 *
 * Nửa cảm giác "đắt tiền" của video giới thiệu đến từ đây chứ không phải từ
 * footage: chữ vào đúng nhịp, con số đếm nhảy. Những thứ này chi phí bằng 0,
 * không bao giờ hỏng, và AI sinh video làm rất tệ.
 *
 * Chữ VÀO BẰNG CÁCH LỘ DẦN TỪ DƯỚI LÊN, không phải mờ dần. Khác biệt tưởng nhỏ
 * nhưng quyết định: chữ mờ dần là ngôn ngữ của trình chiếu, chữ lộ dần sau một
 * mép cắt là ngôn ngữ của title phim. Cùng chi phí.
 */

export const useEntrance = (delayFrames: number) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({
    frame: frame - delayFrames,
    fps,
    config: { damping: 200, mass: 0.55, stiffness: 110 },
    durationInFrames: Math.round(fps * 0.7),
  });
};

/**
 * Khối chữ lộ dần sau mép cắt.
 *
 * clip-path chạy từ 100% xuống 0% trong khi chữ trượt lên — hai chuyển động
 * lệch pha nhau một chút nên chữ có cảm giác "đẩy" mép cắt ra chứ không phải
 * trượt qua nó.
 */
const Reveal: React.FC<{
  delay: number;
  children: React.ReactNode;
  distance?: number;
}> = ({ delay, children, distance = 28 }) => {
  const t = useEntrance(delay);
  return (
    <div style={{ overflow: "hidden", paddingBottom: 2 }}>
      <div
        style={{
          transform: `translateY(${(1 - t) * distance}px)`,
          clipPath: `inset(${(1 - t) * 100}% 0 0 0)`,
          willChange: "transform, clip-path",
        }}
      >
        {children}
      </div>
    </div>
  );
};

/** Dòng nhãn nhỏ viết hoa phía trên câu chính. */
export const Kicker: React.FC<{
  text: string;
  accent: string;
  delay?: number;
}> = ({ text, accent, delay = 0 }) => {
  const k = useTypeScale();
  const t = useEntrance(delay);
  if (!text) return null;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 16,
        marginBottom: 22,
        opacity: t,
      }}
    >
      <div
        style={{
          width: 46 * t,
          height: 3,
          backgroundColor: accent,
          flexShrink: 0,
        }}
      />
      <div
        style={{
          fontFamily: FONT_FAMILY,
          fontSize: TYPE.kicker.fontSize * k,
          fontWeight: TYPE.kicker.fontWeight,
          letterSpacing: TYPE.kicker.letterSpacing * k,
          lineHeight: TYPE.kicker.lineHeight,
          textTransform: "uppercase",
          color: "rgba(255,255,255,0.82)",
          textShadow: "0 2px 16px rgba(0,0,0,0.7)",
        }}
      >
        {text}
      </div>
    </div>
  );
};

export const DisplayText: React.FC<{
  text: string;
  accent: string;
  delay?: number;
  /** Chấm màu nhấn cuối câu. Mặc định TẮT — dùng cho câu chốt, không dùng đại trà. */
  dot?: boolean;
}> = ({ text, accent, delay = 4, dot = false }) => {
  const k = useTypeScale();
  if (!text) return null;

  // Chỉ thêm chấm khi câu chưa tự kết thúc bằng dấu câu, nếu không sẽ ra "lớp học..".
  const needsDot = dot && !/[.!?…:,]$/.test(text.trim());

  return (
    <Reveal delay={delay} distance={34}>
      <div
        style={{
          fontFamily: FONT_FAMILY,
          fontSize: fitDisplaySize(text) * k,
          fontWeight: TYPE.display.fontWeight,
          lineHeight: TYPE.display.lineHeight,
          letterSpacing: TYPE.display.letterSpacing * k,
          color: "#FFFFFF",
          textWrap: "balance",
          textShadow: "0 4px 40px rgba(0,0,0,0.5)",
        }}
      >
        {text}
        {needsDot ? <span style={{ color: accent }}>.</span> : null}
      </div>
    </Reveal>
  );
};

export const SubText: React.FC<{ text: string; delay?: number }> = ({
  text,
  delay = 11,
}) => {
  const k = useTypeScale();
  if (!text) return null;

  return (
    <div style={{ marginTop: 18 }}>
      <Reveal delay={delay} distance={20}>
        <div
          style={{
            fontFamily: FONT_FAMILY,
            fontSize: TYPE.sub.fontSize * k,
            fontWeight: TYPE.sub.fontWeight,
            lineHeight: TYPE.sub.lineHeight,
            letterSpacing: TYPE.sub.letterSpacing * k,
            color: "rgba(255,255,255,0.8)",
            textWrap: "balance",
            textShadow: "0 2px 24px rgba(0,0,0,0.6)",
          }}
        >
          {text}
        </div>
      </Reveal>
    </div>
  );
};

/**
 * Con số đếm nhảy.
 *
 * Cảnh ấn tượng nhất trong một video giới thiệu thường không phải cảnh quay —
 * mà là khoảnh khắc con số chạy lên. Tốn 0 đồng.
 */
export const CountUp: React.FC<{
  value: number;
  unit: string;
  label: string;
  accent: string;
}> = ({ value, unit, label, accent }) => {
  const k = useTypeScale();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const t = spring({
    frame: frame - 6,
    fps,
    config: { damping: 200, mass: 1.1, stiffness: 60 },
    durationInFrames: Math.round(fps * 1.5),
  });

  const decimals = Number.isInteger(value) ? 0 : 1;
  const shown = (value * t).toFixed(decimals);
  const labelT = useEntrance(Math.round(fps * 1.1));

  return (
    <div style={{ fontFamily: FONT_FAMILY }}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          color: "#FFFFFF",
          fontSize: TYPE.stat.fontSize * k,
          fontWeight: TYPE.stat.fontWeight,
          lineHeight: TYPE.stat.lineHeight,
          letterSpacing: TYPE.stat.letterSpacing * k,
          fontVariantNumeric: "tabular-nums",
          textShadow: "0 8px 60px rgba(0,0,0,0.5)",
        }}
      >
        {shown}
        <span
          style={{
            color: accent,
            fontSize: 132,
            letterSpacing: -4,
            marginLeft: 18,
          }}
        >
          {unit}
        </span>
      </div>
      <div
        style={{
          fontSize: TYPE.sub.fontSize * k,
          fontWeight: 600,
          color: "rgba(255,255,255,0.88)",
          marginTop: 16,
          opacity: labelT,
          transform: `translateY(${(1 - labelT) * 18}px)`,
          textWrap: "balance",
        }}
      >
        {label}
      </div>
    </div>
  );
};

/** Thanh màu thương hiệu — mỏ neo thị giác khi cảnh không có kicker. */
export const AccentBar: React.FC<{ color: string; delay?: number }> = ({
  color,
  delay = 0,
}) => {
  const t = useEntrance(delay);
  return (
    <div
      style={{
        width: 92 * t,
        height: 5,
        backgroundColor: color,
        marginBottom: 26,
      }}
    />
  );
};

/** Ô tên doanh nghiệp — phương án thay thế khi chưa có số liệu xác minh. */
export const PartnerChips: React.FC<{ partners: string[]; accent: string }> = ({
  partners,
  accent,
}) => {
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 14,
        fontFamily: FONT_FAMILY,
      }}
    >
      {partners.map((name, i) => (
        <Chip
          key={name}
          name={name}
          accent={accent}
          delay={6 + i * Math.round(fps * 0.09)}
        />
      ))}
    </div>
  );
};

const Chip: React.FC<{ name: string; accent: string; delay: number }> = ({
  name,
  accent,
  delay,
}) => {
  const k = useTypeScale();
  const t = useEntrance(delay);
  return (
    <div
      style={{
        fontSize: TYPE.chip.fontSize * k,
        fontWeight: TYPE.chip.fontWeight,
        letterSpacing: TYPE.chip.letterSpacing * k,
        color: "#FFFFFF",
        padding: "14px 24px",
        backgroundColor: "rgba(255,255,255,0.08)",
        border: `1px solid ${accent}55`,
        backdropFilter: "blur(12px)",
        opacity: t,
        transform: `translateY(${(1 - t) * 20}px)`,
      }}
    >
      {name}
    </div>
  );
};
