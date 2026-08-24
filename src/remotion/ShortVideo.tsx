import React from "react";
import { AbsoluteFill, Audio, Sequence } from "remotion";
import { loadFont } from "@remotion/google-fonts/BeVietnamPro";
import { BrandMark, FilmOverlay } from "./components/Film";
import { SceneView } from "./components/Scene";
import { Subtitle } from "./components/Subtitle";
import { mediaSrc } from "./media";
import { LOOK_SPECS } from "./look";
import { FONT_FAMILY } from "./theme";
import type { Subject, VideoProps } from "@/lib/types";

// Be Vietnam Pro được thiết kế riêng cho tiếng Việt — dấu thanh không đè lên
// dấu mũ, chữ "ệ" "ộ" "ữ" đọc rõ ở cỡ nhỏ. Font hệ thống thường xử lý tệ chỗ này.
loadFont("normal", { weights: ["400", "500", "600", "700", "800"] });

/**
 * Video ngắn dọc 9:16.
 *
 * Toàn bộ nội dung đến từ props: đổi hồ sơ là ra video khác, cùng nhịp và cùng
 * bộ nhận diện. Chuyển cảnh là cắt thẳng — cắt thẳng đúng nhịp luôn hơn mọi
 * hiệu ứng chuyển cảnh loè loẹt, và video nghiệp dư lộ ra chính ở chỗ lạm dụng
 * transition.
 */
const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[.,!?;:—–…"'“”‘’()]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Phụ đề có lặp lại chữ đã hiện trên màn hình không?
 *
 * Chữ trên màn hình và phụ đề phục vụ hai việc khác nhau: một bên là thông
 * điệp, một bên là lời đọc. Khi hai cái trùng nhau thì màn hình có hai dòng chữ
 * giống hệt chồng lên nhau — rối và trông cẩu thả.
 *
 * So khớp theo TỈ LỆ CHỮ TRÙNG chứ không theo tiền tố. Cảnh số liệu là lý do:
 * ở đó lời đọc "Ba năm, hệ cao đẳng, nghề Cắt gọt kim loại" nằm rải trong con
 * số lớn và nhãn dưới nó, không nằm liền một mạch ở đầu câu nào cả — phép so
 * tiền tố không bắt được, và phụ đề lặp lại y nguyên cái nhãn ngay phía trên.
 */
function echoesOnScreen(narration: string, onScreen: string[]): boolean {
  const words = normalise(narration).split(" ").filter(Boolean);
  if (words.length === 0) return false;

  const shown = new Set(normalise(onScreen.join(" ")).split(" ").filter(Boolean));
  if (shown.size === 0) return false;

  const hits = words.filter((w) => shown.has(w)).length;
  return hits / words.length >= 0.7;
}

/**
 * Chữ cho mỏ neo thương hiệu ở đỉnh khung.
 *
 * Ưu tiên tên tổ chức mẹ — với video giới thiệu một khoa, thứ cần neo suốt 60
 * giây là tên TRƯỜNG, không phải tên khoa đã nằm sẵn ở chữ lớn.
 *
 * Nhưng mỏ neo là một HÀNG NGANG: chấm màu, chữ, rồi vạch kẻ chạy hết bề ngang.
 * Chữ dài quá thì nó xuống dòng, vạch kẻ mất chỗ, và cái đáng lẽ là chi tiết
 * mờ ở góc trên biến thành một khối chữ hai dòng tranh chấp với chữ chính —
 * đúng ca "Maple Institute of Strategy, Technology and Commerce", 52 ký tự.
 * Quá ngưỡng thì rơi về tên ngắn; tên đầy đủ vẫn còn nguyên chỗ của nó ở cảnh
 * kết, nơi có cả khung để trải ra.
 */
const BRAND_MARK_MAX_CHARS = 34;

function brandMarkText(subject: Subject): string {
  // Mặc định tại chỗ: --props=file.json nạp thẳng JSON, không qua Zod.
  const parent = (subject.parentName ?? "").trim();
  const name = (subject.name ?? "").trim();
  if (parent && parent.length <= BRAND_MARK_MAX_CHARS) return parent;
  return name || parent;
}

/**
 * Cảnh này có ảnh chụp thật không?
 *
 * Quyết định lượng hạt phim phủ lên nó. Cảnh nền đồ hoạ và cảnh kết là hình
 * vector sạch — hạt trên đó không hoà vào đâu cả, chỉ thành lấm tấm nhảy loạn.
 */
function isPhotographic(scene: VideoProps["storyboard"]["scenes"][number]): boolean {
  return Boolean(scene.videoUrl || scene.mediaId);
}

export const ShortVideo: React.FC<VideoProps> = ({ storyboard, subject }) => {
  const media = new Map(subject.media.map((m) => [m.id, m]));
  /**
   * Mặc định tại chỗ — cùng lý do với `music` ở dưới, nhưng chỗ này vỡ nặng hơn.
   *
   * `remotion render --props=file.json` nạp thẳng JSON, KHÔNG qua Zod. Hai bản
   * dựng cũ nhất trong `data/jobs` được lưu trước khi có bộ màu nên thiếu hẳn
   * trường `look`, và `LOOK_SPECS[undefined]` là `undefined` — dòng
   * `backgroundColor: LOOK_SPECS[look].field` ngay dưới đây ném lỗi ở khung đầu
   * tiên. Render qua giao diện thì không lộ vì đường đó parse bằng Zod trước.
   */
  const look = storyboard.look ?? "thep";
  const subtitles = storyboard.subtitles ?? true;

  // Cảnh thuần chữ chỉ nhận một phần năm lượng hạt — đủ để không lộ ra là hai
  // thế giới khác nhau, không đủ để thành nhiễu trên nền phẳng.
  let cursorForTexture = 0;
  const texture = storyboard.scenes.map((scene) => {
    const from = cursorForTexture;
    cursorForTexture += scene.durationInFrames;
    return {
      from,
      to: cursorForTexture,
      amount: isPhotographic(scene) ? 1 : 0.2,
    };
  });

  // Khoảng lặng đầu cảnh trước khi giọng vào — cùng con số mà bộ tính nhịp dùng
  // để suy thời lượng, nên hình và tiếng luôn khớp mép.
  const leadInFrames = Math.round(0.3 * storyboard.fps);

  /**
   * Nhạc nền, tự hạ xuống khi có lời đọc.
   *
   * Khoảng có lời được suy từ chính storyboard chứ không phân tích âm thanh:
   * cảnh nào có file giọng thì khoảng đó là khoảng có lời. Cách này tất định,
   * không tốn gì, và đủ đúng — vì thời lượng cảnh vốn đã được đo bằng file
   * giọng nên hai thứ khớp mép sẵn.
   *
   * Hạ và nâng có DỐC ba phần mười giây. Cắt thẳng âm lượng nghe rõ như một
   * cú giật, và đó là dấu hiệu nhận ra ngay của video ghép máy.
   */
  /**
   * Mặc định tại chỗ, không dựa vào Zod.
   *
   * Đường đi qua ứng dụng luôn parse bằng Zod nên `music` chắc chắn có. Nhưng
   * `remotion render --props=file.json` nạp thẳng JSON, và mọi bản dựng lưu
   * trước khi có nhạc nền đều thiếu khối này — component vỡ ngay khung đầu.
   * Một dòng mặc định ở đây rẻ hơn nhiều so với việc đi vá mọi file JSON cũ.
   */
  const music = storyboard.music ?? { url: "", gain: 0.22, duck: true };
  const rampFrames = Math.max(1, Math.round(0.3 * storyboard.fps));
  const voiceSpans: Array<[number, number]> = [];
  {
    let at = 0;
    for (const scene of storyboard.scenes) {
      if (scene.audioUrl)
        voiceSpans.push([at + leadInFrames, at + scene.durationInFrames]);
      at += scene.durationInFrames;
    }
  }

  const musicVolume = (frame: number) => {
    if (!music.duck) return music.gain;
    // Còn bao xa tới khoảng có lời gần nhất, tính bằng khung hình.
    let distance = Infinity;
    for (const [from, to] of voiceSpans) {
      if (frame >= from && frame < to) {
        distance = 0;
        break;
      }
      distance = Math.min(
        distance,
        frame < from ? from - frame : frame - to + 1,
      );
    }
    const t = Math.min(distance / rampFrames, 1);
    // Trong lúc có lời, nhạc còn một phần ba mức nền.
    return music.gain * (0.34 + 0.66 * t);
  };

  let cursor = 0;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: LOOK_SPECS[look].field,
        fontFamily: FONT_FAMILY,
      }}
    >
      {storyboard.scenes.map((scene, index) => {
        const from = cursor;
        cursor += scene.durationInFrames;
        return (
          <Sequence
            key={scene.id}
            from={from}
            durationInFrames={scene.durationInFrames}
            layout="none"
          >
            <SceneView
              scene={scene}
              subject={subject}
              media={media}
              index={index}
              look={look}
            />
            {subtitles &&
            scene.narration &&
            // Cảnh kết là một tấm danh thiếp: tên khoa, hotline, website đã nằm
            // sẵn trên màn hình ở cỡ chữ lớn. Chồng thêm phụ đề lên đó chỉ tạo
            // ra dòng chữ thứ tư nhắc lại dòng thứ nhất.
            scene.layout !== "outro" &&
            !echoesOnScreen(scene.narration, [
              scene.onScreenText,
              scene.onScreenSubtext,
              scene.stat?.label ?? "",
              scene.stat ? `${scene.stat.value} ${scene.stat.unit}` : "",
            ]) ? (
              <Subtitle
                narration={scene.narration}
                durationInFrames={scene.durationInFrames}
                accent={subject.brand.accent || "#F2A104"}
                leadInFrames={leadInFrames}
              />
            ) : null}
            {scene.audioUrl ? (
              <Sequence from={leadInFrames} layout="none">
                <Audio src={mediaSrc(scene.audioUrl)} />
              </Sequence>
            ) : null}
          </Sequence>
        );
      })}

      {/* Mỏ neo thương hiệu, hạt phim và tối góc nằm NGOÀI vòng lặp cảnh: cả ba
          phải liên tục qua các nhát cắt. Riêng hạt, nếu sinh cho từng cảnh thì
          mỗi lần cắt hoa văn lại nhảy — mắt bắt được ngay và cảm giác phim mất
          sạch. */}
      {/* Nhạc chạy xuyên qua mọi nhát cắt — đặt ngoài vòng lặp cảnh. */}
      {music.url ? (
        <Audio src={mediaSrc(music.url)} volume={musicVolume} loop />
      ) : null}

      <BrandMark
        text={brandMarkText(subject)}
        accent={subject.brand.accent || "#F2A104"}
      />
      {/* Mặc định tại chỗ: --props=file.json nạp thẳng JSON, mọi bản dựng lưu
          trước khi có công tắc này đều thiếu trường `grain`. */}
      <FilmOverlay
        look={look}
        texture={texture}
        grain={storyboard.grain ?? true}
      />
    </AbsoluteFill>
  );
};
