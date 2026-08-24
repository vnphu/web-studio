import { MissingFalKeyError } from "./clip";
import { AVOID_ALWAYS, getVisualStyle, sentence } from "./styles";

/**
 * Tầng sinh ảnh (text-to-image) — đi qua fal.ai.
 *
 * Đây là "nấc 0", đứng TRƯỚC ba nấc chất lượng hình đã có. Nó gỡ đúng nút thắt
 * lớn nhất của studio này: kho ảnh nghèo và độ phân giải thấp. Ảnh sinh ra đẻ
 * đã là 1080×1920 nên vào thẳng nấc "tràn khung", không phải lách qua cửa sổ
 * phim — và làm đầu vào cho image-to-video thì cho clip đẹp hơn hẳn một tấm ảnh
 * điện thoại 600px.
 *
 * HAI CHẾ ĐỘ, và chế độ thứ hai mới là chế độ quan trọng:
 *
 *   "moi"     — sinh từ chữ. Dùng để tạo nhân vật lần đầu.
 *   "theo-mau" — sinh có ẢNH THAM CHIẾU. Đây là cơ chế duy nhất giữ cho nhân
 *                vật giống nhau qua các cảnh. Không có nó thì mỗi cảnh ra một
 *                người khác, và chuỗi nhật ký mất luôn nhân vật dẫn.
 *
 * RANH GIỚI TRUNG THỰC — được ép trong `MediaAsset.aiGenerated`, không phải chỉ
 * ghi chú ở đây: ảnh sinh bị đánh dấu vĩnh viễn trong kho. Với video giới thiệu
 * một tổ chức có thật, dựng ra "cơ sở vật chất" bằng AI là bịa bằng hình, đúng
 * bản chất với điều mà luật "không bịa số liệu" đã cấm. Nhân vật dẫn cho một
 * kênh nhật ký thì khác hẳn: không ai hiểu nhầm nó là bằng chứng về cái gì.
 */

const FAL_QUEUE = "https://queue.fal.run";

/** Model sinh ảnh từ chữ. Ảnh dọc gốc, không phải ảnh vuông đem cắt. */
const MODEL_NEW = "fal-ai/bytedance/seedream/v4/text-to-image";

/**
 * Model sinh ảnh CÓ tham chiếu — giữ nhân vật.
 *
 * Chọn Seedream chứ không chọn nano-banana, và lý do là ĐỘ PHÂN GIẢI, không
 * phải chất lượng: nano-banana chỉ nhận `aspect_ratio`, không nhận kích thước,
 * nên nó trả về 768×1344. Đưa vào khung 1080×1920 là phải phóng 1,43 lần —
 * đúng cái ngưỡng khiến hệ thống đẩy ảnh xuống "cửa sổ phim" thay vì cho tràn
 * khung. Sinh ảnh mà vẫn phải lách qua cửa sổ thì mất gần hết lợi ích của việc
 * sinh ảnh.
 *
 * Seedream nhận `image_size` nên trả thẳng 1080×1920. nano-banana giữ lại làm
 * dự phòng: nó bám nhân vật tốt, chỉ là nhỏ.
 */
const MODEL_REF = "fal-ai/bytedance/seedream/v4/edit";
/**
 * Dự phòng.
 *
 * Cùng lý do với tầng clip: chế độ hỏng khó lường nhất không phải lỗi HTTP mà
 * là tác vụ báo COMPLETED nhưng không kèm ảnh — kiểm duyệt nuốt kết quả. Bắt
 * riêng ca đó và chạy lại bằng model khác.
 */
const FALLBACK_NEW = "fal-ai/flux/dev";
const FALLBACK_REF = "fal-ai/nano-banana/edit";

class NoImageReturned extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function buildBody(
  model: string,
  prompt: string,
  references: string[],
  size: ImageSize,
): Record<string, unknown> {
  if (model.includes("nano-banana")) {
    return {
      prompt,
      image_urls: references,
      aspect_ratio: size.width > size.height ? "16:9" : "9:16",
      output_format: "png",
      num_images: 1,
    };
  }
  if (model.includes("seedream")) {
    return {
      prompt,
      ...(references.length ? { image_urls: references } : {}),
      image_size: size,
      max_images: 1,
      enable_safety_checker: true,
    };
  }
  // flux
  return {
    prompt,
    image_size: size,
    num_images: 1,
    enable_safety_checker: true,
  };
}

/** Đào URL ảnh ra khỏi phản hồi — mỗi họ model trả một hình dạng khác nhau. */
function pickImageUrl(payload: unknown): string | null {
  const d = payload as {
    images?: Array<{ url?: string }>;
    image?: { url?: string };
    url?: string;
  };
  return d?.images?.[0]?.url ?? d?.image?.url ?? d?.url ?? null;
}

async function runFalImage(
  falKey: string,
  model: string,
  prompt: string,
  references: string[],
  size: ImageSize,
): Promise<string> {
  const headers = {
    Authorization: `Key ${falKey}`,
    "Content-Type": "application/json",
  };

  const submit = await fetch(`${FAL_QUEUE}/${model}`, {
    method: "POST",
    headers,
    body: JSON.stringify(buildBody(model, prompt, references, size)),
  });

  const text = await submit.text();
  if (submit.status !== 200 && submit.status !== 202) {
    // 422 = prompt hoặc ảnh bị từ chối. Đổi model, không phải lỗi cứng.
    if (submit.status === 422) throw new NoImageReturned(text.slice(0, 200));
    throw new Error(`fal.ai ${submit.status}: ${text.slice(0, 200)}`);
  }

  const data = JSON.parse(text) as {
    status_url?: string;
    response_url?: string;
  };

  const direct = pickImageUrl(JSON.parse(text));
  if (direct) return direct;

  const { status_url: statusUrl, response_url: resultUrl } = data;
  if (!statusUrl || !resultUrl)
    throw new Error("fal không trả status_url/response_url.");

  // Sinh một ảnh nhanh hơn sinh clip nhiều — thường dưới ba mươi giây.
  for (let i = 0; i < 60; i++) {
    await sleep(2000);
    const sr = await fetch(statusUrl, { headers });
    if (sr.status !== 200) continue;

    const status = ((await sr.json()) as { status?: string }).status;
    if (status === "FAILED") throw new Error("fal báo FAILED.");
    if (status !== "COMPLETED") continue;

    const rr = await fetch(resultUrl, { headers });
    const url = pickImageUrl(await rr.json().catch(() => ({})));
    if (url) return url;

    throw new NoImageReturned("COMPLETED nhưng không kèm ảnh.");
  }

  throw new Error("fal chạy quá hai phút, đã bỏ chờ.");
}

export interface ImageResult {
  buffer: Buffer;
  modelUsed: string;
  usedFallback: boolean;
  width: number;
  height: number;
}

/**
 * Đọc kích thước thật từ file, không tin vào kích thước đã yêu cầu.
 *
 * Model không phải lúc nào cũng trả đúng cỡ mình xin — nano-banana bỏ qua hẳn
 * yêu cầu kích thước. Ghi bừa 1080×1920 vào kho là nói dối đúng cái bộ máy
 * đóng khung: nó sẽ tưởng ảnh đủ lớn để tràn khung rồi phóng 1,43 lần, và cả
 * nguyên tắc "không bao giờ phóng quá độ phân giải gốc" sụp theo.
 *
 * PNG: rộng và cao nằm ở byte 16–24 của khối IHDR, big-endian.
 * JPEG: dò các khối SOF.
 */
export function readImageSize(buf: Buffer): { width: number; height: number } {
  if (buf.length > 24 && buf.toString("ascii", 12, 16) === "IHDR") {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }

  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1];
      // SOF0–SOF15, bỏ qua DHT(c4), DAC(cc) và RSTn.
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
      ) {
        return {
          height: buf.readUInt16BE(i + 5),
          width: buf.readUInt16BE(i + 7),
        };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }

  return { width: 0, height: 0 };
}

/**
 * Khổ ảnh cần sinh.
 *
 * Trước bản này con số 1080×1920 nằm cắm cứng ở ba chỗ trong file, nên MỌI ảnh
 * sinh ra đều là ảnh dọc — kể cả khi câu lệnh nói rõ "horizontal 16:9
 * widescreen". Model nghe câu lệnh nhưng `image_size` mới là thứ quyết định, và
 * hai thứ đó mâu thuẫn thì kích thước thắng. Đo được đúng ca này khi dựng bản
 * ngang cho YouTube: chín câu lệnh ngang, chín ảnh dọc trả về.
 *
 * Mặc định vẫn là dọc — đó là khổ chính của studio này.
 */
export type ImageSize = { width: number; height: number };
export const VERTICAL_SIZE: ImageSize = { width: 1080, height: 1920 };
export const LANDSCAPE_SIZE: ImageSize = { width: 1920, height: 1080 };

export async function generateImage(opts: {
  prompt: string;
  /** URL công khai hoặc data URL của ảnh tham chiếu. Có thì giữ được nhân vật. */
  references?: string[];
  size?: ImageSize;
}): Promise<ImageResult> {
  const falKey = process.env.FAL_KEY;
  if (!falKey) throw new MissingFalKeyError();

  const refs = opts.references ?? [];
  const attempts = refs.length
    ? [MODEL_REF, FALLBACK_REF]
    : [MODEL_NEW, FALLBACK_NEW];

  let lastError: Error | null = null;
  for (const [i, model] of attempts.entries()) {
    try {
      const url = await runFalImage(
        falKey,
        model,
        opts.prompt,
        refs,
        opts.size ?? VERTICAL_SIZE,
      );
      const file = await fetch(url);
      if (!file.ok) throw new Error(`Không tải được ảnh (${file.status}).`);
      const buffer = Buffer.from(await file.arrayBuffer());
      const { width, height } = readImageSize(buffer);
      return { buffer, modelUsed: model, usedFallback: i > 0, width, height };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (!(err instanceof NoImageReturned) && i === attempts.length - 1) break;
    }
  }
  throw lastError ?? new Error("Không sinh được ảnh.");
}

/* --------------------------- dựng câu prompt --------------------------- */

/**
 * Bản mô tả nhân vật.
 *
 * Viết một lần, dùng lại nguyên văn ở MỌI cảnh sau. Đây là chỗ dễ sai nhất:
 * người ta hay mô tả lại nhân vật bằng lời khác nhau ở mỗi cảnh, và mô hình
 * hiểu thành người khác. Kèm với ảnh tham chiếu, câu mô tả bất biến này là hai
 * nửa của cùng một cơ chế.
 */
export function buildCharacterPrompt(opts: {
  look: string;
  aspect?: "chan-dung" | "toan-than";
  styleId?: string;
}): string {
  const style = getVisualStyle(opts.styleId ?? "tai-lieu");
  const shot =
    opts.aspect === "toan-than"
      ? "Full body, standing, centred"
      : "Head and shoulders portrait, centred, looking at camera";

  return [
    `${shot}. ${opts.look}.`,
    "Soft key light from the left, gentle fill, clean neutral background with subtle depth.",
    `${style.imageLook}.`,
    // KHÔNG được nhắc chữ "text" trong câu mô tả bố cục, kể cả khi ý là chừa
    // chỗ TRỐNG cho chữ. Model đọc thấy "text" là nó vẽ chữ — và vì nó không
    // biết viết, cái nó vẽ ra là những dòng nguệch ngoạc vô nghĩa nằm ngay
    // giữa vùng đáng lẽ để trống. Mô tả khoảng trống bằng chính khoảng trống.
    "Vertical 9:16 composition, subject in the upper two thirds, lower third plain and uncluttered.",
    sentence(AVOID_ALWAYS, style.avoid, "avoid extra limbs", "avoid distorted hands"),
  ].join(" ");
}

/**
 * Chân dung TOÀN THÂN cho nhân vật sẽ đi lại trong clip.
 *
 * Vì sao cần một hàm riêng thay vì chỉ đặt `aspect: "toan-than"`: lệnh máy quay
 * đi theo người (`theo-nguoi`, `theo-sau`, `vong-quanh` trong `clip.ts`) đòi ảnh
 * nguồn phải thấy được CHÂN. Đưa một ảnh chân dung nửa người vào rồi bảo model
 * cho người đó bước đi thì nó phải bịa ra phần dưới, và phần bịa đổi theo từng
 * khung — đó chính là cái người ta thấy dưới dạng "chân biến dạng, dáng đi sai".
 * Chừa chỗ quanh người cũng vậy: model cần biết sàn ở đâu mới đặt được bước chân.
 */
export function buildWalkerPrompt(opts: {
  look: string;
  setting?: string;
  styleId?: string;
}): string {
  const style = getVisualStyle(opts.styleId ?? "tai-lieu");
  return [
    `Full body from head to feet, standing, weight on one leg, centred. ${opts.look}.`,
    opts.setting
      ? `Standing in ${opts.setting}, floor clearly visible beneath the feet.`
      : "Standing on a clearly visible floor, plain uncluttered surroundings.",
    "Room to move on both sides of the subject.",
    "Soft natural light from one side, gentle fill.",
    `${style.imageLook}.`,
    "Vertical 9:16 composition, whole body inside the frame with margin above the head and below the feet.",
    sentence(AVOID_ALWAYS, style.avoid, "avoid cropped feet", "avoid extra limbs", "avoid distorted hands"),
  ].join(" ");
}

/**
 * Cảnh có nhân vật đó, dùng cùng với ảnh tham chiếu.
 *
 * Một lệnh camera, một dòng ánh sáng — cùng ba luật của công thức Jimeng đã áp
 * cho tầng clip. Prompt sinh ảnh loạn thì clip sinh từ nó cũng loạn theo.
 */
export function buildScenePrompt(opts: {
  action: string;
  setting: string;
  light?: string;
  styleId?: string;
  /**
   * Ảnh này sẽ làm đầu vào cho một clip có người đi lại.
   *
   * Đổi hai thứ: thấy cả người từ đầu tới chân, và chừa chỗ hai bên để bước.
   * Xem ghi chú ở `buildWalkerPrompt` — cùng một lý do.
   */
  forWalking?: boolean;
}): string {
  const style = getVisualStyle(opts.styleId ?? "tai-lieu");
  return [
    `Same person as the reference image, unchanged face and clothing.`,
    `${opts.action} in ${opts.setting}.`,
    opts.forWalking
      ? "Full body from head to feet, floor visible beneath the feet, room to move on both sides."
      : "",
    `${opts.light ?? "Soft natural light, calm and even"}.`,
    `${style.imageLook}.`,
    // Xem ghi chú ở buildCharacterPrompt: không nhắc chữ "text".
    opts.forWalking
      ? "Vertical 9:16 composition, whole body inside the frame, lower third plain and uncluttered."
      : "Vertical 9:16 composition, subject in the upper two thirds, lower third plain and uncluttered.",
    sentence(AVOID_ALWAYS, style.avoid, "avoid distorted hands", "avoid identity drift"),
  ]
    .filter(Boolean)
    .join(" ");
}
