import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Grade } from "./Film";
import { mediaSrc } from "../media";
import { LOOK_SPECS } from "../look";
import type { Framing, Look, MediaAsset, Motion } from "@/lib/types";

/**
 * Đặt một ảnh tĩnh vào khung dọc, có chuyển động máy quay.
 *
 * ĐIỀU QUAN TRỌNG NHẤT TRONG FILE NÀY: không bao giờ phóng ảnh vượt quá độ phân
 * giải gốc của nó.
 *
 * Ảnh tư liệu thực tế gần như luôn là ảnh NGANG. Đưa ảnh 1280×720 vào khung dọc
 * 1080×1920 mà bắt phủ kín thì phải phóng 2,67 lần — ở mức đó ảnh nhoè hẳn, và
 * mọi chuyển động camera đều lộ răng cưa nhấp nháy. Đó là lý do phiên bản trước
 * phải cho những cảnh đó đứng yên, và kết quả là slideshow.
 *
 * Lối thoát không nằm ở chỗ chuyển động khéo hơn, mà ở chỗ THÔI BẮT ẢNH PHỦ KÍN
 * KHUNG. Cùng tấm 1280×720 đặt vào một cửa sổ rộng đúng 1080 là phép THU NHỎ
 * 0,84 lần — sắc nét tuyệt đối. Và vì không còn phóng quá cỡ nên chuyển động
 * camera dùng lại được, thậm chí mạnh tay hơn.
 *
 * Ràng buộc kỹ thuật tệ nhất trở thành ngôn ngữ hình. Ba cách đặt dưới đây chỉ
 * là ba nấc của cùng một nguyên tắc đó.
 */

/** Ảnh đủ lớn để phủ kín khung mà không phóng quá mức này thì cho tràn khung. */
const FULL_MAX_UPSCALE = 1.15;
/** Ngưỡng phóng theo bề ngang để còn dùng được cửa sổ phim. */
const WINDOW_MAX_UPSCALE = 1.35;
/** Ảnh quá nhỏ chỉ được phóng tới mức này, và phải thu vào một thẻ hẹp. */
const CARD_MAX_UPSCALE = 1.35;

/** Mép trên cửa sổ phim, theo tỉ lệ chiều cao khung. Cố định để mọi cảnh khớp mép. */
const WINDOW_TOP = 0.175;
/** Tâm quang học khi cảnh không có chữ — hơi cao hơn tâm hình học. */
const WINDOW_CENTER = 0.44;
/** Cửa sổ không bao giờ vuông hơn hay dẹt hơn hai con số này. */
const WINDOW_RATIO_MIN = 1.45;
const WINDOW_RATIO_MAX = 2.4;

const CAMERA_EASE = Easing.bezier(0.33, 0, 0.18, 1);

export type ResolvedFraming = Exclude<Framing, "auto">;

/**
 * Chọn cách đặt ảnh — thuần số học trên độ phân giải thật, không đoán.
 *
 * Đây là hàm khiến người dùng không phải khai báo gì: đẩy ảnh nào vào cũng ra
 * cách đặt đẹp nhất mà độ phân giải của nó cho phép.
 */
export function resolveFraming(
  imgW: number,
  imgH: number,
  frameW: number,
  frameH: number,
  requested: Framing = "auto",
): ResolvedFraming {
  if (requested !== "auto") return requested;
  if (!imgW || !imgH) return "full";

  const coverUpscale = Math.max(frameW / imgW, frameH / imgH);
  if (coverUpscale <= FULL_MAX_UPSCALE) return "full";

  if (frameW / imgW <= WINDOW_MAX_UPSCALE) return "window";

  return "card";
}

/**
 * Ảnh nằm ở đâu trong khung.
 *
 * Cảnh CÓ chữ thì ảnh neo mép trên, và khối chữ đặt ngay dưới đáy ảnh — đó là
 * điều khiến chữ và hình đọc ra là một khối, thay vì hai thứ rời nhau ở hai đầu
 * khung. Cảnh KHÔNG có chữ thì ảnh về tâm quang học, nếu không sẽ thừa ra một
 * mảng tối lớn ở dưới và khung trông như bị hụt.
 *
 * Scene.tsx gọi đúng hàm này để biết đặt chữ ở đâu, nên hai bên không bao giờ
 * lệch nhau.
 */
export type PlateGeometry = {
  framing: ResolvedFraming;
  /** null khi ảnh tràn khung — lúc đó chữ neo đáy vùng an toàn như thường. */
  box: { left: number; top: number; width: number; height: number } | null;
};

export function plateGeometry(
  asset: { width: number; height: number; framing?: Framing },
  frameW: number,
  frameH: number,
  anchor: "top" | "center",
): PlateGeometry {
  const framing = resolveFraming(
    asset.width,
    asset.height,
    frameW,
    frameH,
    asset.framing ?? "auto",
  );
  if (framing === "full") return { framing, box: null };

  let width: number;
  let height: number;

  if (framing === "window") {
    const ratio = Math.min(
      Math.max(asset.width / asset.height || WINDOW_RATIO_MIN, WINDOW_RATIO_MIN),
      WINDOW_RATIO_MAX,
    );
    width = frameW;
    height = Math.round(width / ratio);
  } else {
    width = Math.round(
      Math.min(frameW * 0.86, asset.width * CARD_MAX_UPSCALE),
    );
    height = Math.round((width * asset.height) / asset.width);
  }

  const top =
    anchor === "center"
      ? Math.round(frameH * WINDOW_CENTER - height / 2)
      : Math.round(frameH * WINDOW_TOP);

  return {
    framing,
    box: { left: Math.round((frameW - width) / 2), top, width, height },
  };
}

/**
 * Chuyển động máy quay, tính theo phần trăm của chính khối hình.
 *
 * Biên độ nhỏ và CÓ EASING. Zoom tuyến tính đều tăm tắp trông như máy chạy;
 * người quay thật luôn vào chậm, giữa nhanh, ra chậm. Và chỉ MỘT lệnh camera
 * mỗi cảnh — vừa đẩy vừa lia vừa xoay là hình giật, đây là lỗi kinh điển.
 */
function cameraTransform(motion: Motion, p: number, headroom: number): string {
  // Dư địa phóng là tỉ lệ NHÂN, không phải hiệu số.
  //
  // Bản trước lấy hiệu (trần − mức phóng hiện tại) rồi kẹp ở 7%, và kết quả là
  // mọi cảnh đều chạy đúng 7% dù dư địa thật khác nhau hàng chục lần. Ảnh
  // 1280px đặt trong cửa sổ rộng 1080 đang ở mức 0,84× — nó phóng thêm được tới
  // 60% mà vẫn chưa chạm độ phân giải gốc, nhưng lại bị đối xử y như tấm 859px
  // vốn chỉ còn 7%. Đó là lý do chuyển động nhìn như không có: hệ thống tự trói
  // mình theo tấm ảnh yếu nhất.
  const zoom = Math.min(0.18, Math.max(0.03, headroom));
  const pan = Math.min(0.09, Math.max(0.015, headroom * 0.45));

  switch (motion) {
    case "push-in":
      return `scale(${1 + zoom * p})`;
    case "pull-out":
      return `scale(${1 + zoom * (1 - p)})`;
    case "pan-left":
      return `scale(${1 + zoom * 0.5}) translateX(${interpolate(p, [0, 1], [pan, -pan]) * 100}%)`;
    case "pan-right":
      return `scale(${1 + zoom * 0.5}) translateX(${interpolate(p, [0, 1], [-pan, pan]) * 100}%)`;
    case "dolly-in":
    case "dolly-out": {
      // Dolly khác zoom ở chỗ phối cảnh THẬT SỰ đổi — có xoay trục rất nhẹ nên
      // mặt phẳng ảnh nghiêng đi trong lúc tiến tới. Đây là mẹo rẻ nhất để một
      // tấm ảnh phẳng có cảm giác chiều sâu.
      const t = motion === "dolly-in" ? p : 1 - p;
      // Quãng đi của máy quay tỉ lệ với dư địa: ảnh còn nhiều chỗ thì cho đi xa.
      const z = interpolate(t, [0, 1], [0, 120 + 900 * Math.min(zoom, 0.18)]);
      const yaw = interpolate(t, [0, 1], [-0.7, 0.35]);
      const pitch = interpolate(t, [0, 1], [0.35, -0.2]);
      return `translateZ(${z}px) rotateY(${yaw}deg) rotateX(${pitch}deg) scale(${1 + zoom * 0.6})`;
    }
    case "still":
    default:
      // Kể cả "đứng yên" vẫn thở 1,5%. Khung hình chết cứng giữa một video có
      // nhịp là chỗ mắt nhận ra đây là ảnh chứ không phải cảnh quay.
      return `scale(${1 + 0.015 * p})`;
  }
}

const isDolly = (m: Motion) => m === "dolly-in" || m === "dolly-out";

/**
 * Ảnh có chuyển động + quầng sáng.
 *
 * Quầng sáng là bản sao chính tấm ảnh đó, làm mờ mạnh và đẩy sáng, chồng bằng
 * blend "screen" — nên chỉ vùng vốn đã sáng mới loang ra. Đây là cách phim nhựa
 * phản ứng với nguồn sáng gắt, và nó cứu đúng chỗ ảnh điện thoại yếu nhất: hồ
 * quang hàn, đèn xưởng, trời nắng cháy.
 */
const Moving: React.FC<{
  url: string;
  motion: Motion;
  p: number;
  headroom: number;
  look: Look;
  objectPosition: string;
}> = ({ url, motion, p, headroom, look, objectPosition }) => {
  const spec = LOOK_SPECS[look];
  const transform = cameraTransform(motion, p, headroom);
  const base: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    objectPosition,
    transform,
    transformOrigin: "center center",
    willChange: "transform",
    backfaceVisibility: "hidden",
  };

  return (
    <>
      <Img src={url} style={{ ...base, filter: spec.filter }} />
      {spec.bloom > 0 ? (
        <AbsoluteFill style={{ mixBlendMode: "screen", opacity: spec.bloom }}>
          <Img
            src={url}
            style={{
              ...base,
              filter: "blur(34px) brightness(1.5) saturate(1.25)",
            }}
          />
        </AbsoluteFill>
      ) : null}
      <Grade look={look} />
    </>
  );
};

export const Plate: React.FC<{
  asset: MediaAsset;
  motion: Motion;
  durationInFrames: number;
  look: Look;
  /** "top" khi cảnh có chữ đặt bên dưới, "center" khi cảnh chỉ có hình. */
  anchor?: "top" | "center";
}> = ({ asset, motion, durationInFrames, look, anchor = "top" }) => {
  const frame = useCurrentFrame();
  const { width: frameW, height: frameH } = useVideoConfig();
  const spec = LOOK_SPECS[look];

  const p = interpolate(frame, [0, Math.max(durationInFrames - 1, 1)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: CAMERA_EASE,
  });

  const url = mediaSrc(asset.url);
  const { framing, box } = plateGeometry(asset, frameW, frameH, anchor);
  const objectPosition = `${asset.focusX * 100}% ${asset.focusY * 100}%`;

  /**
   * Nền phủ kín khung quanh ô ảnh.
   *
   * Ba lớp, và cả ba đều cần. Chỉ để ảnh mờ không thôi thì ra một mảng tối
   * phẳng lì, và ô ảnh trông như dán lên nền đen — đó chính là cảm giác "thô".
   *
   *   1. Ảnh gốc mờ mạnh, tối     — giữ đúng tông màu của cảnh
   *   2. Lưới kỹ thuật rất nhạt   — cho nền có kết cấu, và nối cảnh có ảnh với
   *                                 cảnh đồ hoạ thành cùng một hệ
   *   3. Quầng sáng thương hiệu   — phá thế phẳng, dồn mắt về ô ảnh
   *
   * Nền TRÔI NGƯỢC chiều chuyển động trong ô ảnh. Thị sai giữa hai lớp là thứ
   * làm khung hình có chiều sâu mà không tốn thêm gì.
   */
  const Field = () => (
    <AbsoluteFill style={{ backgroundColor: spec.field, overflow: "hidden" }}>
      <Img
        src={url}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition,
          transform: `scale(${1.42 + 0.04 * p}) translateY(${-8 * p}px)`,
          filter: "blur(72px) saturate(0.7) brightness(0.38)",
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.055) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.055) 1px, transparent 1px)`,
          backgroundSize: "112px 112px",
          transform: `translateY(${18 * p}px)`,
          opacity: 0.5,
        }}
      />
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 62% 34% at 50% ${
            38 + 4 * p
          }%, ${spec.highlightTint} 0%, transparent 70%)`,
        }}
      />
    </AbsoluteFill>
  );

  /**
   * Xử lý bên trong ô ảnh: tối bốn góc + viền trong.
   *
   * Tối góc trong ô là thứ biến một hình chữ nhật ảnh thành một KHUNG HÌNH. Ảnh
   * tư liệu chụp vội luôn có rìa lộn xộn — bàn ghế, dây điện, người đi ngang —
   * và đó là phần mắt bắt được đầu tiên khi thấy "ảnh chưa qua xử lý".
   */
  const Inner = () => (
    <>
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          background:
            "radial-gradient(ellipse 74% 74% at 50% 48%, rgba(0,0,0,0) 46%, rgba(0,0,0,0.34) 82%, rgba(0,0,0,0.52) 100%)",
        }}
      />
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          boxShadow:
            "inset 0 0 0 1px rgba(255,255,255,0.14), inset 0 0 70px rgba(0,0,0,0.5)",
        }}
      />
    </>
  );

  if (framing === "full") {
    const coverUpscale = Math.max(frameW / asset.width, frameH / asset.height);
    return (
      <AbsoluteFill
        style={{
          overflow: "hidden",
          backgroundColor: spec.field,
          perspective: isDolly(motion) ? "1400px" : undefined,
        }}
      >
        <Moving
          url={url}
          motion={motion}
          p={p}
          headroom={FULL_MAX_UPSCALE / coverUpscale - 1}
          look={look}
          objectPosition={objectPosition}
        />
      </AbsoluteFill>
    );
  }

  if (framing === "window" && box) {
    // Cửa sổ hẹp hơn khung nên ảnh được THU NHỎ — dư địa phóng rất rộng, và đó
    // là lý do những cảnh này chuyển động mạnh tay hơn mà vẫn sắc.
    const upscale = box.width / asset.width;
    return (
      <AbsoluteFill style={{ overflow: "hidden", backgroundColor: spec.field }}>
        <Field />
        <div
          style={{
            position: "absolute",
            left: box.left,
            top: box.top,
            width: box.width,
            height: box.height,
            overflow: "hidden",
            perspective: isDolly(motion) ? "1400px" : undefined,
            boxShadow: "0 40px 120px rgba(0,0,0,0.6)",
          }}
        >
          <Moving
            url={url}
            motion={motion}
            p={p}
            headroom={WINDOW_MAX_UPSCALE / upscale - 1}
            look={look}
            objectPosition={objectPosition}
          />
          <Inner />
        </div>
      </AbsoluteFill>
    );
  }

  // card — ảnh quá nhỏ để làm gì khác. Thu vào một thẻ hẹp và thừa nhận nó là
  // ảnh tư liệu. Phóng nó lên cho "hoành tráng" chỉ tổ khoe ra chỗ vỡ.
  if (!box) return <Field />;
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: spec.field }}>
      <Field />
      <div
        style={{
          position: "absolute",
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height,
          overflow: "hidden",
          boxShadow:
            "0 40px 120px rgba(0,0,0,0.66), inset 0 0 0 1px rgba(255,255,255,0.14)",
        }}
      >
        <Moving
          url={url}
          motion="still"
          p={p}
          headroom={0}
          look={look}
          objectPosition={objectPosition}
        />
        <Inner />
      </div>
    </AbsoluteFill>
  );
};
