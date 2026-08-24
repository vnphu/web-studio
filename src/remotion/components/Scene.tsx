import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, useVideoConfig } from "remotion";
import { GraphicBackdrop, pickVariant } from "./Graphic";
import { Grade, Scrim } from "./Film";
import { Plate, plateGeometry } from "./Plate";
import {
  AccentBar,
  CountUp,
  DisplayText,
  Kicker,
  PartnerChips,
  SubText,
  useEntrance,
} from "./Type";
import { mediaSrc } from "../media";
import { LOOK_SPECS } from "../look";
import { FONT_FAMILY, safeFor, TYPE, typeScaleFor } from "../theme";
import type { Look, MediaAsset, Scene as SceneData, Subject } from "@/lib/types";

/** Khung nội dung nằm trong vùng an toàn của TikTok/Reels/Shorts. */
const SafeArea: React.FC<{
  children: React.ReactNode;
  align?: "bottom" | "center";
}> = ({ children, align = "bottom" }) => {
  const { width, height } = useVideoConfig();
  // Căn giữa phải dùng đệm ĐỐI XỨNG. Vùng an toàn vốn lệch (đáy 24%, đỉnh 10%)
  // vì giao diện nền tảng che đáy nhiều hơn che đỉnh — căn giữa trong cái hộp
  // lệch đó thì khối chữ trôi lên cao khoảng 130px và cả nửa dưới khung bỏ trống.
  const SAFE = safeFor(width, height);
  const padY = align === "center" ? height * 0.15 : undefined;
  return (
    <AbsoluteFill
      style={{
        paddingTop: padY ?? height * SAFE.top,
        paddingBottom: padY ?? height * SAFE.bottom,
        paddingLeft: width * SAFE.left,
        paddingRight: width * SAFE.right,
        display: "flex",
        flexDirection: "column",
        justifyContent: align === "bottom" ? "flex-end" : "center",
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/**
 * Khối chữ đặt ngay dưới đáy ảnh.
 *
 * Khác biệt so với việc thả chữ xuống đáy vùng an toàn: khi ảnh nằm trong cửa
 * sổ, đáy ảnh ở khoảng 55% chiều cao còn đáy vùng an toàn ở 76% — thả xuống đó
 * thì giữa hình và chữ hở ra một mảng tối 300px, và hai thứ đọc ra là hai khối
 * rời nhau. Neo vào đáy ảnh thì chúng thành một khối.
 */
const CopyBelow: React.FC<{
  top: number;
  children: React.ReactNode;
}> = ({ top, children }) => {
  const { width, height } = useVideoConfig();
  const SAFE = safeFor(width, height);
  /**
   * Kẹp không cho khối chữ tụt khỏi khung.
   *
   * `top` được tính từ đáy ảnh, và với ảnh DỌC đặt trong khung NGANG thì đáy
   * ảnh nằm thấp hơn cả đáy khung — toạ độ đó rơi ra ngoài màn hình và khối chữ
   * lớn biến mất, chỉ còn phụ đề. Đo được đúng ca này khi thử khổ 1920×1080.
   * Quá ngưỡng thì trả chữ về neo đáy vùng an toàn như cảnh tràn khung.
   */
  const maxTop = height * (1 - SAFE.bottom) - 220;
  return (
    <div
      style={{
        position: "absolute",
        top: Math.min(top, maxTop),
        left: width * SAFE.left,
        right: width * SAFE.right,
      }}
    >
      {children}
    </div>
  );
};

export const SceneView: React.FC<{
  scene: SceneData;
  subject: Subject;
  media: Map<string, MediaAsset>;
  index: number;
  look: Look;
}> = ({ scene, subject, media, index, look }) => {
  const { width, height } = useVideoConfig();
  const accent = subject.brand.accent || "#F2A104";
  const primary = subject.brand.primary || "#0B3D91";
  const asset = scene.mediaId ? media.get(scene.mediaId) : undefined;

  /**
   * Chữ bóng khổng lồ ở nền: ưu tiên con số trong chữ lớn, không có thì lấy
   * từ dài nhất. Đây là thứ khiến cảnh thuần chữ vẫn có lớp sâu.
   *
   * Nhưng CHỈ khi từ đó đủ ngắn để nằm gọn trong khung. Chữ bóng được vẽ ở cỡ
   * cực lớn, nên một từ bảy tám chữ cái sẽ tràn ra ngoài và người xem chỉ thấy
   * phần giữa — "chuẩn" thành "uẩn", "Canada" thành "ana". Ở khổ dọc nó còn
   * kín đáo; ở khổ ngang khung rộng gấp đôi nên mảnh chữ cụt phình to và đọc ra
   * như lỗi font. Con số thì luôn dùng được: "100", "24", "4" vốn đã ngắn, và
   * chúng chính là thứ đáng phóng to.
   *
   * Không có gì hợp thì trả về rỗng — biến thể chữ bóng tự nhường chỗ cho biến
   * thể khác, không có cảnh nào bị trống.
   */
  const GHOST_MAX_CHARS = 4;
  const longestWord =
    scene.onScreenText.split(/\s+/).sort((a, b) => b.length - a.length)[0] ?? "";
  const ghostText =
    scene.onScreenText.match(/\d+/)?.[0] ??
    (longestWord.length <= GHOST_MAX_CHARS ? longestWord : "");

  const hasCopy = Boolean(
    scene.kicker || scene.onScreenText || scene.onScreenSubtext,
  );

  /**
   * Ảnh nằm ở đâu — và do đó chữ nằm ở đâu.
   *
   * Cảnh không có chữ thì ảnh về giữa khung; có chữ thì ảnh neo trên và chữ bám
   * ngay dưới nó.
   */
  const geom =
    asset && !scene.videoUrl
      ? plateGeometry(asset, width, height, hasCopy ? "top" : "center")
      : null;

  /**
   * Ảnh đặt trong cửa sổ hay thẻ thì nền quanh nó đã tối sẵn — phủ thêm một lớp
   * scrim đậm nữa là khung xám xịt hết. Chỉ cảnh tràn khung mới cần scrim mạnh.
   */
  const scrimStrength = scene.videoUrl
    ? 1
    : geom?.framing === "full"
      ? 1
      : geom
        ? 0.42
        : 0.3;

  /**
   * Nền của cảnh.
   *
   * Ưu tiên clip AI nếu có — đó là chuyển động thật, sinh khung hình mới. Chưa
   * có clip thì rơi về làm động ảnh tĩnh, chưa có ảnh thì rơi về nền thương
   * hiệu. Ba nấc này là toàn bộ thang chất lượng hình của hệ thống.
   */
  const Backdrop: React.FC<{ dim?: number }> = ({ dim = 0 }) => (
    <>
      {scene.videoUrl ? (
        <AbsoluteFill style={{ backgroundColor: LOOK_SPECS[look].field }}>
          <OffthreadVideo
            src={mediaSrc(scene.videoUrl)}
            muted
            // Clip AI có độ dài cố định 5 hoặc 10 giây, thường dài hơn cảnh —
            // phát từ đầu rồi để Sequence cắt là đủ.
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: LOOK_SPECS[look].filter,
            }}
          />
          {/*
            Quầng sáng cho clip — bản sao chính clip đó, mờ mạnh, chồng "screen".

            Cùng cơ chế mà `Plate` dùng cho ảnh tĩnh, và nó phải có ở đây vì lý
            do đã ghi ở đầu look.ts: lớp phim là thứ NỐI các nguồn hình khác nhau
            thành một bộ, nên hở ra một cảnh không có là mắt đọc ngay ra "ghép từ
            nhiều chỗ". Trước bản này, cảnh clip là cảnh duy nhất thiếu quầng
            sáng, và vì clip hay được dùng cho cảnh hook thì chỗ hở nằm đúng ba
            giây đầu.

            Giá phải trả là clip bị giải mã hai lần mỗi khung hình. Đó là lý do
            nó bám theo `spec.bloom` — bộ màu nào tắt quầng sáng thì không tốn gì.
          */}
          {LOOK_SPECS[look].bloom > 0 ? (
            <AbsoluteFill
              style={{
                mixBlendMode: "screen",
                opacity: LOOK_SPECS[look].bloom,
              }}
            >
              <OffthreadVideo
                src={mediaSrc(scene.videoUrl)}
                muted
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  filter: "blur(34px) brightness(1.5) saturate(1.25)",
                }}
              />
            </AbsoluteFill>
          ) : null}
          <Grade look={look} />
        </AbsoluteFill>
      ) : asset ? (
        <Plate
          asset={asset}
          motion={scene.motion}
          durationInFrames={scene.durationInFrames}
          look={look}
          anchor={hasCopy ? "top" : "center"}
        />
      ) : (
        <>
          <GraphicBackdrop
            variant={pickVariant(index)}
            primary={primary}
            accent={accent}
            durationInFrames={scene.durationInFrames}
            ghost={ghostText}
          />
          {/*
            Nền đồ hoạ nhận lớp phủ màu, nhưng KHÔNG nhận bộ lọc tương phản.

            look.ts nói ba lớp đầu áp cho mọi cảnh "kể cả nền đồ hoạ", và trước
            bản này nền đồ hoạ không nhận lớp nào — mắt bắt được ngay chỗ cắt
            giữa cảnh có ảnh và cảnh thuần chữ. Nhưng áp cả `spec.filter` thì sai
            theo hướng khác: nền này được vẽ TỪ màu thương hiệu của đối tượng,
            và `saturate(0.84)` sẽ kéo màu xanh của trường lệch đi. Chỉnh màu tồn
            tại để hoà những tấm ảnh chụp ở bốn thời điểm về cùng một tông — nền
            vector không có vấn đề đó, nó vốn đã đúng tông sẵn.

            Nên chỉ lấy phần nối: hai lớp phủ bóng/sáng. Chúng là soft-light nên
            không dịch sắc màu, chỉ đặt cảnh vào cùng một ánh sáng.
          */}
          <Grade look={look} />
        </>
      )}
      {dim > 0 ? (
        <AbsoluteFill style={{ backgroundColor: `rgba(6,8,14,${dim})` }} />
      ) : null}
    </>
  );

  if (scene.layout === "outro") {
    return <Outro scene={scene} subject={subject} look={look} />;
  }

  if (scene.layout === "logo-wall") {
    return (
      <AbsoluteFill>
        <GraphicBackdrop
          variant="luoi"
          primary={primary}
          accent={accent}
          durationInFrames={scene.durationInFrames}
        />
        <SafeArea align="center">
          {scene.kicker ? (
            <Kicker text={scene.kicker} accent={accent} />
          ) : (
            <AccentBar color={accent} />
          )}
          <DisplayText text={scene.onScreenText} accent={accent} />
          <div style={{ height: 38 }} />
          <PartnerChips partners={scene.partners} accent={accent} />
        </SafeArea>
      </AbsoluteFill>
    );
  }

  if (scene.layout === "quote") {
    return (
      <AbsoluteFill>
        <Backdrop dim={0.62} />
        <SafeArea align="center">
          <div
            style={{
              fontFamily: FONT_FAMILY,
              fontSize: 128,
              fontWeight: 700,
              lineHeight: 0.62,
              color: accent,
              marginBottom: 6,
            }}
          >
            “
          </div>
          <DisplayText text={scene.onScreenText} accent={accent} />
          <SubText text={scene.onScreenSubtext} />
        </SafeArea>
      </AbsoluteFill>
    );
  }

  if (scene.layout === "stat" && scene.stat) {
    return (
      <AbsoluteFill>
        <Backdrop dim={0.6} />
        <SafeArea align="center">
          {scene.kicker ? (
            <Kicker text={scene.kicker} accent={accent} />
          ) : (
            <AccentBar color={accent} />
          )}
          <CountUp
            value={scene.stat.value}
            unit={scene.stat.unit}
            label={scene.stat.label}
            accent={accent}
          />
        </SafeArea>
      </AbsoluteFill>
    );
  }

  // full-bleed — mặc định
  const copy = (
    <>
      {scene.kicker ? <Kicker text={scene.kicker} accent={accent} /> : null}
      <DisplayText text={scene.onScreenText} accent={accent} />
      <SubText text={scene.onScreenSubtext} />
    </>
  );

  return (
    <AbsoluteFill>
      <Backdrop />
      <Scrim strength={scrimStrength} />
      {!hasCopy ? null : geom?.box ? (
        <CopyBelow top={geom.box.top + geom.box.height + 56}>{copy}</CopyBelow>
      ) : (
        <SafeArea>{copy}</SafeArea>
      )}
    </AbsoluteFill>
  );
};

const Outro: React.FC<{ scene: SceneData; subject: Subject; look: Look }> = ({
  scene,
  subject,
  look,
}) => {
  const { width, height } = useVideoConfig();
  const k = typeScaleFor(width, height);
  const accent = subject.brand.accent || "#F2A104";
  const primary = subject.brand.primary || "#0B3D91";
  const logoT = useEntrance(2);
  const nameT = useEntrance(8);
  const ctaT = useEntrance(16);

  return (
    <AbsoluteFill style={{ backgroundColor: LOOK_SPECS[look].field }}>
      {/* Lưới kỹ thuật, không phải khối màu trượt: biến thể "khoi-mau" vẽ một
          thanh màu đặc cắt ngang khung ở khoảng giữa, và ở cảnh kết nó chạy
          thẳng qua ô hotline — trông như lỗi dựng chứ không như thiết kế. */}
      <GraphicBackdrop
        variant="luoi"
        primary={primary}
        accent={accent}
        durationInFrames={scene.durationInFrames}
      />
      <SafeArea align="center">
        {subject.brand.logoUrl ? (
          <Img
            src={mediaSrc(subject.brand.logoUrl)}
            style={{
              width: 190,
              height: 190,
              objectFit: "contain",
              // Logo trường là file nền trắng. Đặt thẳng lên nền tối thì nó ra
              // một ô trắng vuông trông như ảnh chưa tách nền. Cho hẳn nó thành
              // huy hiệu tròn có đệm — cùng cái nền trắng đó, nhưng đọc ra là
              // chủ ý thiết kế.
              backgroundColor: "#FFFFFF",
              borderRadius: 999,
              padding: 18,
              marginBottom: 40,
              opacity: logoT,
              transform: `scale(${0.92 + logoT * 0.08})`,
            }}
          />
        ) : (
          <AccentBar color={accent} />
        )}

        <div
          style={{
            fontFamily: FONT_FAMILY,
            fontSize: TYPE.displaySmall.fontSize * k,
            fontWeight: TYPE.displaySmall.fontWeight,
            lineHeight: TYPE.displaySmall.lineHeight,
            letterSpacing: TYPE.displaySmall.letterSpacing * k,
            color: "#FFFFFF",
            opacity: nameT,
            transform: `translateY(${(1 - nameT) * 26}px)`,
            textWrap: "balance",
          }}
        >
          {scene.onScreenText}
        </div>

        {subject.parentName ? (
          <div
            style={{
              fontFamily: FONT_FAMILY,
              fontSize: 34,
              fontWeight: 500,
              color: "rgba(255,255,255,0.68)",
              marginTop: 14,
              opacity: nameT,
            }}
          >
            {subject.parentName}
          </div>
        ) : null}

        <div
          style={{
            marginTop: 44,
            opacity: ctaT,
            transform: `translateY(${(1 - ctaT) * 20}px)`,
          }}
        >
          {scene.onScreenSubtext ? (
            <div
              style={{
                display: "inline-block",
                fontFamily: FONT_FAMILY,
                fontSize: 36,
                fontWeight: 700,
                color: "#0A0A0B",
                backgroundColor: accent,
                padding: "18px 34px",
              }}
            >
              {scene.onScreenSubtext}
            </div>
          ) : null}
          {/* Chỉ hiện website riêng khi nó CHƯA nằm trong ô kêu gọi — nếu không
              sẽ ra hai dòng địa chỉ giống nhau chồng lên nhau. */}
          {subject.website &&
          !scene.onScreenSubtext.includes(subject.website) ? (
            <div
              style={{
                fontFamily: FONT_FAMILY,
                fontSize: 30,
                fontWeight: 500,
                color: "rgba(255,255,255,0.62)",
                marginTop: 20,
              }}
            >
              {subject.website}
            </div>
          ) : null}
        </div>
      </SafeArea>
    </AbsoluteFill>
  );
};
