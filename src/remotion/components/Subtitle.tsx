import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT_FAMILY, safeFor, TYPE, typeScaleFor } from "../theme";
import { countSyllables } from "@/lib/timing";

/**
 * Phụ đề chạy theo lời đọc.
 *
 * Phần lớn người xem TikTok/Reels xem TẮT TIẾNG. Không có phụ đề thì với họ
 * video chỉ còn mấy dòng chữ lớn rời rạc — mất hẳn nội dung.
 *
 * Hai luật lấy từ pipeline đã chạy thật:
 *   - Phụ đề là TOÀN BỘ lời dẫn chia theo thời gian, KHÔNG cắt cụt bằng "…".
 *   - Chia chunk theo thời gian tỉ lệ với số chữ, để chữ đổi đúng lúc giọng đọc
 *     tới đó thay vì đổi đều tăm tắp.
 */

/** Số chữ tối đa hiện cùng lúc. Quá dài là mắt phải đọc thay vì xem. */
const MAX_SYLLABLES_PER_CHUNK = 9;

export function chunkNarration(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];

  // Ưu tiên ngắt ở dấu câu — chỗ giọng đọc cũng nghỉ.
  const parts = clean
    .split(/(?<=[.,;:!?—])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const part of parts) {
    if (countSyllables(part) <= MAX_SYLLABLES_PER_CHUNK) {
      chunks.push(part);
      continue;
    }
    // Câu dài thì cắt theo cụm chữ, không cắt giữa từ.
    const words = part.split(/\s+/);
    let buf: string[] = [];
    for (const w of words) {
      buf.push(w);
      if (buf.length >= MAX_SYLLABLES_PER_CHUNK) {
        chunks.push(buf.join(" "));
        buf = [];
      }
    }
    if (buf.length) chunks.push(buf.join(" "));
  }
  return chunks;
}

export const Subtitle: React.FC<{
  narration: string;
  durationInFrames: number;
  accent: string;
  /** Trễ đầu cảnh, khớp với khoảng lặng trước khi giọng vào. */
  leadInFrames: number;
}> = ({ narration, durationInFrames, accent, leadInFrames }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const SAFE = safeFor(width, height);
  const k = typeScaleFor(width, height);

  const chunks = chunkNarration(narration);
  if (chunks.length === 0) return null;

  // Chia thời lượng tỉ lệ với số chữ: cụm dài được hiện lâu hơn.
  const weights = chunks.map((c) => Math.max(countSyllables(c), 1));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const usable = Math.max(durationInFrames - leadInFrames, 1);

  let cursor = leadInFrames;
  let active = "";
  for (let i = 0; i < chunks.length; i++) {
    const span = Math.round((weights[i] / totalWeight) * usable);
    if (frame >= cursor && frame < cursor + span) {
      active = chunks[i];
      break;
    }
    cursor += span;
  }
  // Sau cụm cuối vẫn giữ chữ trên màn hình tới hết cảnh, không để trống đột ngột.
  if (!active && frame >= cursor) active = chunks[chunks.length - 1];
  if (!active) return null;

  return (
    <AbsoluteFill
      style={{
        // Nằm ngay trên vùng giao diện của nền tảng, dưới khối chữ lớn.
        paddingBottom: height * (SAFE.bottom - 0.072),
        paddingLeft: 72,
        paddingRight: 72,
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        alignItems: "center",
      }}
    >
      {/*
        Không có hộp nền.

        Hộp đen bo góc là dấu hiệu nhận dạng của phụ đề tự động — nó nói với
        người xem rằng video này do máy ghép. Chữ trắng đặt thẳng lên hình là
        cách phim làm, và ở đây nó đọc được vì hai lớp đã lo sẵn: scrim đáy
        khung và bóng đổ dưới đây. Gạch chân màu nhấn rất mảnh giữ lại mỏ neo
        thương hiệu mà không dựng lại cái hộp.
      */}
      <div
        style={{
          fontFamily: FONT_FAMILY,
          fontSize: TYPE.caption.fontSize * k,
          fontWeight: TYPE.caption.fontWeight,
          lineHeight: TYPE.caption.lineHeight,
          letterSpacing: TYPE.caption.letterSpacing * k,
          color: "#FFFFFF",
          textAlign: "center",
          textWrap: "balance",
          paddingBottom: 10,
          borderBottom: `2px solid ${accent}99`,
          textShadow:
            "0 2px 10px rgba(0,0,0,0.95), 0 6px 30px rgba(0,0,0,0.8)",
        }}
      >
        {active}
      </div>
    </AbsoluteFill>
  );
};
