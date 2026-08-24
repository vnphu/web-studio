import { promises as fs } from "node:fs";
import path from "node:path";
import { getClipMove } from "./clip-moves";
import { AVOID_ALWAYS, getVisualStyle, sentence } from "./styles";

/**
 * Tầng sinh clip AI (image-to-video) — đi qua fal.ai.
 *
 * Đây là nấc duy nhất cho ra chuyển động THẬT: mô hình sinh khung hình mới, có
 * thị sai giữa vật gần và vật xa. Ảnh tĩnh biến đổi bằng CSS — dù easing khéo
 * đến đâu — vẫn chỉ là "ảnh được làm động", không thành "cảnh quay".
 *
 * Ba quyết định dưới đây rút từ polaris-studio-engine, một pipeline đã chạy
 * thật và đã trả giá:
 *
 *   1. KHÔNG dùng Veo. Repo đó cấm tuyệt đối: kiểm duyệt nội dung thất thường
 *      và lỗi "Failed-to-download" gây tính tiền hai lần.
 *   2. Đi qua fal.ai, KHÔNG gọi thẳng BytePlus/ModelArk. Gọi thẳng từng bị
 *      tính phí trên gói "miễn phí" rồi khoá tài khoản.
 *   3. Luôn có chuỗi dự phòng. Chế độ hỏng khó lường nhất không phải lỗi HTTP
 *      mà là tác vụ báo COMPLETED nhưng không kèm video (do kiểm duyệt) —
 *      phải bắt riêng và render lại bằng model khác.
 */

const FAL_QUEUE = "https://queue.fal.run";

export type TierId = "cinematic" | "long" | "premium";

export interface Tier {
  id: TierId;
  label: string;
  model: string;
  /** Chi phí tương đối, lấy nấc rẻ nhất làm 1. */
  costX: number;
  note: string;
}

/**
 * Bậc engine. Mặc định là Seedance — rẻ nhất, và trùng luôn với model dự phòng
 * đã được kiểm chứng là ổn định nhất trong bộ. Nâng lên Kling chỉ khi nhìn kết
 * quả thật thấy chưa đạt, chứ không nâng theo cảm tính.
 */
export const TIERS: Tier[] = [
  {
    id: "long",
    label: "Seedance v1 Pro — mặc định",
    model: "fal-ai/bytedance/seedance/v1/pro/image-to-video",
    costX: 1,
    note: "Rẻ nhất, và cũng chính là model dự phòng đã kiểm chứng ổn định nhất. Bắt đầu ở đây.",
  },
  {
    id: "cinematic",
    label: "Kling Pro 2.1 — nâng cấp",
    model: "fal-ai/kling-video/v2.1/pro/image-to-video",
    costX: 3,
    note: "Vật lý và chuyển động nhỉnh hơn. Đắt gấp ba — chỉ dùng khi Seedance ra chưa đạt.",
  },
  {
    id: "premium",
    label: "Kling Master 2.1 — đắt nhất",
    model: "fal-ai/kling-video/v2.1/master/image-to-video",
    costX: 8,
    note: "Chỉ cho một cảnh chủ lực duy nhất. Đắt gấp tám lần Seedance.",
  },
];

/** Model render lại khi engine chính không trả video. Đã kiểm chứng là ổn định. */
const FALLBACK_MODEL = "fal-ai/bytedance/seedance/v1/pro/image-to-video";

export function getTier(id: string): Tier {
  return TIERS.find((t) => t.id === id) ?? TIERS[0];
}

export class MissingFalKeyError extends Error {
  constructor() {
    super(
      "Chưa có FAL_KEY. Đăng ký tại fal.ai, lấy khoá rồi thêm dòng FAL_KEY=... vào file .env ở thư mục gốc và khởi động lại máy chủ.",
    );
    this.name = "MissingFalKeyError";
  }
}

/** Engine báo xong nhưng không kèm video — thường do kiểm duyệt nuốt mất kết quả. */
class NoVideoReturned extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function mimeFor(file: string): string {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

/**
 * Thân request khác nhau giữa các họ model — Kling nhận "duration" là chuỗi
 * giây, Seedance nhận số. Sai kiểu là bị từ chối 422.
 */
function buildBody(
  model: string,
  prompt: string,
  imageDataUrl: string,
  aspect: string,
  seconds: number,
  /** Lệnh máy quay đã chọn — quyết định có khoá máy hay không. */
  moveId: string,
): Record<string, unknown> {
  /**
   * Làm tròn LÊN, không làm tròn gần nhất.
   *
   * `Scene.tsx` phát clip từ khung đầu rồi để `Sequence` cắt, và nó dựa vào một
   * giả định đã ghi thẳng trong đó: clip luôn dài hơn cảnh. `Math.round` phá
   * đúng giả định ấy ở nửa số trường hợp — cảnh 5,37 giây xin về 5 giây, và
   * 0,37 giây cuối của cảnh không còn hình để phát. Đo được trên bản MapleSTC:
   * 2 trong 9 cảnh hụt hình, mỗi cảnh gần nửa giây, rơi đúng vào lúc chuyển
   * cảnh nên nhìn ra ngay.
   *
   * Làm tròn lên thì phần dư chỉ là mấy khung cuối không bao giờ được phát —
   * không tốn thêm gì, vì fal tính tiền theo bậc thời lượng chứ không theo
   * từng giây lẻ.
   */
  const dur = Math.max(4, Math.min(10, Math.ceil(seconds)));

  if (model.includes("kling")) {
    return {
      prompt,
      image_url: imageDataUrl,
      duration: String(dur <= 5 ? 5 : 10),
      aspect_ratio: aspect,
      negative_prompt:
        "jitter, temporal flicker, identity drift, bent limbs, chaotic composition, text, subtitles, watermark, logo",
    };
  }

  /**
   * Seedance.
   *
   * KHÔNG nhận `negative_prompt`. Tra lược đồ ngày 10/8/2026: chỉ có prompt,
   * resolution, aspect_ratio, image_url, seed, num_frames, camera_fixed,
   * duration, end_image_url. Nghĩa là câu chặn "jitter, temporal flicker,
   * identity drift" mà nhánh Kling ngay bên trên đang gửi thì Seedance không
   * bao giờ nhận được — và Seedance là bậc MẶC ĐỊNH, nên trên thực tế phần lớn
   * clip của studio này đi ra không có lá chắn nào.
   *
   * Đo được hậu quả trên bản MapleSTC: sáu khung liên tiếp trong một phần tư
   * giây, hàm và sống mũi của nhân vật đổi hẳn hình. Người xem không gọi đó là
   * "identity drift", họ gọi là "chớp chớp".
   *
   * Đòn bẩy duy nhất Seedance có là `camera_fixed`. Khoá máy quay thì model chỉ
   * phải sinh chuyển động của chủ thể chứ không phải sinh lại cả phối cảnh, và
   * đó chính là chỗ hình bị trôi nhiều nhất. Bật nó cho những lệnh vốn đã là
   * máy đứng yên — không bật đại trà, vì "máy đi theo người" mà khoá máy thì
   * còn lại đúng một tấm ảnh động.
   *
   * `duration` là CHUỖI, không phải số — lược đồ của fal khai `type: string`.
   * Gửi số thì hiện tại fal vẫn nhận, nhưng đó là lòng tốt của tầng ép kiểu chứ
   * không phải hợp đồng; Kling ngay bên trên đã bắt buộc chuỗi rồi.
   *
   * KHÔNG có tham số nhịp hình. Tra lược đồ ngày 10/8/2026: chỉ có `num_frames`,
   * và model luôn xuất 24 hình/giây. Nghĩa là timeline phải chạy 24 thì clip mới
   * khớp một-đổi-một; để 30 thì cứ 5 khung lại có 1 khung lặp, và một cú máy
   * trôi chậm sẽ khựng thấy rõ.
   */
  return {
    prompt,
    image_url: imageDataUrl,
    duration: String(dur),
    aspect_ratio: aspect,
    resolution: "1080p",
    camera_fixed: moveId === "dung-yen",
  };
}

/** Gọi một model cụ thể trên fal và trả về URL video. */
async function runFalClip(
  falKey: string,
  model: string,
  prompt: string,
  imageDataUrl: string,
  aspect: string,
  seconds: number,
  moveId: string,
): Promise<string> {
  const headers = {
    Authorization: `Key ${falKey}`,
    "Content-Type": "application/json",
  };

  const submit = await fetch(`${FAL_QUEUE}/${model}`, {
    method: "POST",
    headers,
    body: JSON.stringify(
      buildBody(model, prompt, imageDataUrl, aspect, seconds, moveId),
    ),
  });

  const submitText = await submit.text();
  if (submit.status !== 200 && submit.status !== 202) {
    // 422 = prompt hoặc ảnh bị từ chối. Đây là ca nên đổi model, không phải lỗi cứng.
    if (submit.status === 422) throw new NoVideoReturned(submitText.slice(0, 200));
    throw new Error(`fal.ai ${submit.status}: ${submitText.slice(0, 200)}`);
  }

  const data = JSON.parse(submitText) as {
    video?: { url?: string };
    url?: string;
    status_url?: string;
    response_url?: string;
  };

  const direct = data.video?.url ?? data.url;
  if (direct) return direct;

  const statusUrl = data.status_url;
  const resultUrl = data.response_url;
  if (!statusUrl || !resultUrl)
    throw new Error("fal không trả status_url/response_url.");

  // Sinh một clip mất khoảng một đến ba phút.
  for (let i = 0; i < 150; i++) {
    await sleep(4000);
    const sr = await fetch(statusUrl, { headers });
    if (sr.status !== 200) continue;

    const status = ((await sr.json()) as { status?: string }).status;
    if (status === "FAILED") throw new Error("fal báo FAILED.");
    if (status !== "COMPLETED") continue;

    const rr = await fetch(resultUrl, { headers });
    const rd = (await rr.json().catch(() => ({}))) as {
      video?: { url?: string };
      url?: string;
    };
    const url = rd.video?.url ?? rd.url;
    if (url) return url;

    // Báo xong mà không có video: gần như luôn là kiểm duyệt. Đổi model.
    throw new NoVideoReturned("COMPLETED nhưng không kèm video.");
  }

  throw new Error("fal chạy quá mười phút, đã bỏ chờ.");
}

export interface ClipResult {
  buffer: Buffer;
  modelUsed: string;
  usedFallback: boolean;
}

/**
 * Sinh clip từ một ảnh.
 *
 * Thử engine của bậc đã chọn trước; nếu engine đó không trả video thì render
 * lại bằng Seedance v1 Pro. Không có chuỗi dự phòng này thì mỗi lần kiểm duyệt
 * nuốt kết quả là mất cả tiền lẫn cảnh.
 */
export async function generateClip(opts: {
  imagePath: string;
  prompt: string;
  aspect: string;
  seconds: number;
  tierId: string;
  /** Lệnh máy quay — xem CLIP_MOVES. Quyết định có gửi camera_fixed hay không. */
  moveId?: string;
}): Promise<ClipResult> {
  const falKey = process.env.FAL_KEY;
  if (!falKey) throw new MissingFalKeyError();

  const tier = getTier(opts.tierId);
  const bytes = await fs.readFile(opts.imagePath);
  const imageDataUrl = `data:${mimeFor(opts.imagePath)};base64,${bytes.toString("base64")}`;

  const attempts: string[] = [tier.model];
  if (tier.model !== FALLBACK_MODEL) attempts.push(FALLBACK_MODEL);

  let lastError: Error | null = null;

  for (const [i, model] of attempts.entries()) {
    try {
      const url = await runFalClip(
        falKey,
        model,
        opts.prompt,
        imageDataUrl,
        opts.aspect,
        opts.seconds,
        opts.moveId ?? "theo-canh",
      );
      const file = await fetch(url);
      if (!file.ok)
        throw new Error(`Không tải được clip (${file.status}).`);
      return {
        buffer: Buffer.from(await file.arrayBuffer()),
        modelUsed: model,
        usedFallback: i > 0,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      // Lỗi cứng (mạng, sai khoá) thì không đổi model làm gì.
      if (!(err instanceof NoVideoReturned) && i === attempts.length - 1) break;
    }
  }

  throw lastError ?? new Error("Không sinh được clip.");
}

/* --------------------------- dựng câu prompt --------------------------- */

/**
 * Công thức Jimeng 6 bước — chuẩn của giới làm phim AI Trung Quốc, được
 * polaris-studio-engine dùng làm phương pháp chính thức.
 *
 *   [chủ thể tả kỹ] + [động từ hành động cụ thể] + trong [bối cảnh CÓ ÁNH SÁNG]
 *   + camera [MỘT chuyển động duy nhất] + phong cách + tránh [negatives]
 *
 * Ba luật quan trọng nhất rút từ đó:
 *   - CHỈ MỘT lệnh camera mỗi cảnh. Nhiều lệnh là hình giật và loạn.
 *   - Ánh sáng tác động lớn nhất tới chất lượng: một dòng ánh sáng ăn đứt
 *     mười tính từ.
 *   - Tránh từ rủi ro: "fast" trần trụi, "cinematic" đứng một mình,
 *     "epic/amazing/beautiful", "lots of movement" — tất cả đều làm loạn hình.
 */
/** Lệnh suy ra từ `motion` của cảnh, dùng khi người dựng chọn "theo cảnh". */
const CAMERA_MOVES: Record<string, string> = {
  "dolly-in": "camera slowly pushes in",
  "dolly-out": "camera slowly pulls out to reveal the space",
  "push-in": "camera slowly pushes in",
  "pull-out": "camera slowly pulls out",
  "pan-left": "camera pans laterally to the left",
  "pan-right": "camera pans laterally to the right",
  still: "camera locked off, steady",
};

const LIGHTING_BY_TAG: Record<string, string> = {
  hook: "dramatic rim light against a dark background",
  "toan-canh": "soft natural daylight, overcast sky",
  "chi-tiet": "directional key light raking across the surface",
  nguoi: "warm natural window light",
};

export function buildClipPrompt(opts: {
  subject: string;
  sceneText: string;
  motion: string;
  mediaTag: string;
  /** Lệnh máy quay chọn tay. Rỗng hoặc "theo-canh" thì suy từ `motion`. */
  moveId?: string;
  styleId?: string;
}): string {
  const style = getVisualStyle(opts.styleId ?? "tai-lieu");
  const chosen = getClipMove(opts.moveId ?? "theo-canh");
  const move =
    chosen.prompt || CAMERA_MOVES[opts.motion] || CAMERA_MOVES["push-in"];
  const light = LIGHTING_BY_TAG[opts.mediaTag] ?? "soft natural daylight";

  /**
   * Câu tả chuyển động TRONG khung.
   *
   * "Subtle real motion" là câu an toàn cho cảnh vật — và là câu SAI cho cảnh có
   * người đi. Nói "subtle" rồi lại bảo máy đi theo người đang bước là hai lệnh
   * mâu thuẫn trong cùng một câu lệnh, và model xử lý mâu thuẫn bằng cách chọn
   * một bên: gần như luôn chọn "subtle", cho ra một người đứng yên hơi lắc lư
   * trong khi máy quay lượn quanh. Nhìn ra ngay là hỏng, và tiền đã mất rồi.
   */
  const inFrame = chosen.needsPerson
    ? "The person moves at a natural walking pace, full body visible"
    : "Subtle real motion within the frame";

  // Viết như đạo diễn, không xếp thông số kỹ thuật. 60-100 từ là vùng tốt nhất.
  return [
    style.clipOpening(opts.subject),
    opts.sceneText ? `The scene shows ${opts.sceneText.toLowerCase()}.` : "",
    `${inFrame}, ${light}.`,
    `Camera: ${move}, one single continuous movement.`,
    `${style.clipLook}.`,
    sentence(
      "avoid jitter",
      "avoid temporal flicker",
      "avoid identity drift",
      "avoid chaotic composition",
      style.avoid,
      AVOID_ALWAYS,
    ),
  ]
    .filter(Boolean)
    .join(" ");
}
