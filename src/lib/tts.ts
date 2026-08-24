/**
 * Tầng giọng đọc.
 *
 * Đây là mảnh ghép biến thời lượng cảnh từ ƯỚC LƯỢNG thành ĐO ĐƯỢC. Trước khi
 * có giọng, hệ thống suy thời lượng từ số chữ (4,2 âm tiết/giây) để hình dựng
 * trước vẫn khớp nhịp. Khi có file giọng thật, thời lượng lấy đúng độ dài file
 * — và vì hai con số vốn đã sát nhau, storyboard không phải dựng lại.
 *
 * HAI NHÀ CUNG CẤP, ưu tiên ElevenLabs.
 *
 * Giọng Gemini (Kore, Puck, Charon…) thuộc nhóm ĐA NGÔN NGỮ: một mô hình đọc
 * mọi thứ tiếng. Nghe tiếng Anh thì tốt, nhưng đọc tiếng Việt bị lơ lớ —
 * `polaris-studio-engine` đã bị bắt lỗi đúng chỗ này và ghi lại thành bài học.
 * Với video tuyển sinh gửi cho phụ huynh, giọng lơ lớ là hỏng cả video, dù hình
 * có đẹp đến đâu.
 *
 * Nên: có ELEVENLABS_API_KEY thì dùng ElevenLabs; không có thì rơi về Gemini và
 * hệ thống vẫn chạy. Cả hai đường đều trả WAV 24kHz để phần còn lại không cần
 * biết giọng đến từ đâu.
 */

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
export const TTS_MODEL = "gemini-3.1-flash-tts-preview";

const ELEVEN_BASE = "https://api.elevenlabs.io/v1";

/**
 * Mô hình ElevenLabs. Mặc định `eleven_v3`, và lựa chọn này là kết quả đo, không
 * phải cảm tính.
 *
 * Ba mô hình có hỗ trợ tiếng Việt được thử trên cùng một câu chứa những chữ hay
 * bị đọc sai, rồi chép lại bằng nhận dạng giọng nói để chấm:
 *
 *   eleven_flash_v2_5   78%  — sai: nghề, tiện, phay, chay
 *   eleven_turbo_v2_5   86%  — sai: tiện, chay, chiếc
 *   eleven_v3          100%  — không sai chữ nào
 *
 * Toàn bộ lỗi của hai mô hình kia là SAI DẤU THANH: "nghề" thành "nghe", "tiện"
 * thành "tiền", "chay" thành "chạy". Với tiếng Việt, sai dấu là sai hẳn nghĩa,
 * và người nghe bắt được ngay trong một giây.
 *
 * `eleven_multilingual_v2` không nằm trong danh sách: API khai báo rõ nó KHÔNG
 * hỗ trợ tiếng Việt, và khi bị ép đọc thì nó đoán nhầm sang tiếng Trung — đúng
 * chuyện đã xảy ra ở bản dựng đầu tiên của video này.
 */
export const ELEVEN_MODEL = process.env.ELEVENLABS_MODEL || "eleven_v3";

/**
 * Mô hình chưa nhận `previous_text` / `next_text`.
 *
 * `eleven_v3` trả 400 với hai tham số này. Nghĩa là phải đánh đổi: v3 đọc đúng
 * dấu nhưng không nối được ngữ điệu giữa các cảnh; turbo v2.5 nối được nhưng
 * đọc sai chữ. Chọn v3, vì sai dấu thanh là lỗi CỨNG — người nghe hiểu sai từ.
 * Ngữ điệu hơi lệch ở chỗ nối là lỗi MỀM, và `seed` cố định bù lại một phần.
 */
const MODELS_WITHOUT_CONTEXT = new Set(["eleven_v3"]);

export const modelUsesContext = (model: string) =>
  !MODELS_WITHOUT_CONTEXT.has(model);

/** Ép thứ tiếng, không để mô hình đoán. Xem ghi chú ở ELEVEN_MODEL. */
export const ELEVEN_LANGUAGE = "vi";

/** Gemini TTS trả PCM thô: 24kHz, 16-bit, một kênh. */
const SAMPLE_RATE = 24000;
const BITS_PER_SAMPLE = 16;
const CHANNELS = 1;

/** Giọng Gemini dùng được cho tiếng Việt (mô hình tự nhận diện ngôn ngữ). */
export const VOICES = [
  { id: "Kore", note: "Nữ, chắc chắn — hợp giọng dẫn tuyển sinh" },
  { id: "Puck", note: "Nam, tươi, nhịp nhanh" },
  { id: "Charon", note: "Nam, trầm, uy tín" },
  { id: "Aoede", note: "Nữ, nhẹ, thân thiện" },
  { id: "Leda", note: "Nữ, trẻ" },
  { id: "Fenrir", note: "Nam, mạnh" },
  { id: "Orus", note: "Nam, điềm đạm" },
  { id: "Enceladus", note: "Nam, thì thầm, hợp cảnh chậm" },
] as const;

export class MissingGeminiKeyError extends Error {
  constructor() {
    super(
      "Chưa có GEMINI_API_KEY. Thêm dòng GEMINI_API_KEY=... vào file .env.local ở thư mục gốc rồi khởi động lại máy chủ.",
    );
    this.name = "MissingGeminiKeyError";
  }
}

/**
 * Chuỗi định danh động cơ đọc đang dùng.
 *
 * Vào thẳng dấu vân bên dưới. Đổi nhà cung cấp hay đổi mô hình thì mọi file
 * giọng cũ phải bị coi là cũ — bài học từ chính lần render trước: đổi từ
 * `eleven_multilingual_v2` sang `eleven_turbo_v2_5` để chữa lỗi đọc sai tiếng,
 * nhưng dấu vân chỉ gồm giọng và lời nên vẫn khớp, và hệ thống lặng lẽ dùng lại
 * đúng mười hai file hỏng.
 */
export function ttsEngineTag(): string {
  if (process.env.ELEVENLABS_API_KEY)
    return `elevenlabs:${ELEVEN_MODEL}:${ELEVEN_LANGUAGE}`;
  return `gemini:${TTS_MODEL}`;
}

export { narrationFingerprint } from "./fingerprint";

/** Bọc PCM thô thành WAV để trình duyệt và Remotion phát được. */
function pcmToWav(pcm: Buffer): Buffer {
  const byteRate = (SAMPLE_RATE * CHANNELS * BITS_PER_SAMPLE) / 8;
  const blockAlign = (CHANNELS * BITS_PER_SAMPLE) / 8;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // kích thước khối fmt
  header.writeUInt16LE(1, 20); // 1 = PCM không nén
  header.writeUInt16LE(CHANNELS, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(BITS_PER_SAMPLE, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function pcmSeconds(pcm: Buffer): number {
  return pcm.length / ((SAMPLE_RATE * CHANNELS * BITS_PER_SAMPLE) / 8);
}

const BASE64_RE = /^[A-Za-z0-9+/\r\n]+={0,2}$/;

/**
 * Đào base64 audio ra khỏi response.
 *
 * Cấu trúc phản hồi của Gemini đã đổi vài lần và tài liệu không luôn khớp với
 * API thật. Thay vì bám vào một đường dẫn cố định rồi vỡ mỗi lần Google đổi
 * tên trường, hàm này thử các đường dẫn đã biết trước, rồi rơi về cách tổng
 * quát: quét toàn cây tìm chuỗi base64 đủ dài — dữ liệu audio là thứ duy nhất
 * trong phản hồi có kích thước cỡ đó.
 */
function extractAudio(payload: unknown): string | null {
  const seen = new Set<unknown>();
  const candidates: string[] = [];

  const walk = (node: unknown, named: boolean): string | null => {
    if (!node || typeof node !== "object" || seen.has(node)) return null;
    seen.add(node);

    const obj = node as Record<string, unknown>;

    if (named) {
      for (const key of ["output_audio", "outputAudio", "inlineData", "inline_data", "audio"]) {
        const holder = obj[key];
        if (holder && typeof holder === "object") {
          const data = (holder as Record<string, unknown>).data;
          if (typeof data === "string" && data.length > 256) return data;
        }
      }
    }

    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === "string") {
        // Gom mọi chuỗi dài trông như base64 để dùng làm phương án dự phòng.
        if (value.length > 1024 && BASE64_RE.test(value.slice(0, 512))) {
          candidates.push(value);
        }
        continue;
      }
      if (Array.isArray(value)) {
        for (const item of value) {
          const hit = walk(item, named);
          if (hit) return hit;
        }
      } else {
        const hit = walk(value, named);
        if (hit) return hit;
      }
      void key;
    }
    return null;
  };

  const named = walk(payload, true);
  if (named) return named;

  // Phương án dự phòng: chuỗi base64 dài nhất trong phản hồi.
  seen.clear();
  candidates.length = 0;
  walk(payload, false);
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => b.length - a.length)[0];
}

/** Rút gọn phản hồi để soi cấu trúc mà không in ra hàng trăm KB base64. */
export function describeShape(node: unknown, depth = 0): unknown {
  if (typeof node === "string")
    return node.length > 120 ? `<chuỗi ${node.length} ký tự>` : node;
  if (node === null || typeof node !== "object") return node;
  if (depth > 6) return "…";

  if (Array.isArray(node))
    return node.slice(0, 3).map((n) => describeShape(n, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    out[k] = describeShape(v, depth + 1);
  }
  return out;
}

export interface SpokenLine {
  wav: Buffer;
  seconds: number;
  /** Mã request của ElevenLabs — dùng để nối ngữ cảnh cho câu kế tiếp. */
  requestId?: string;
}

/**
 * Ngữ cảnh của một câu trong cả bài đọc.
 *
 * Mỗi cảnh là một lần gọi API riêng, và mặc định lần gọi nào cũng tưởng mình là
 * cả bài. Hậu quả nghe rõ nhất ở những câu ngắn: "Và mang giải về." — bốn chữ,
 * đứng một mình — bị đọc thành một câu trần thuật đầy đủ, lên giọng ở đầu và
 * rơi hẳn ở cuối, nên lạc hẳn khỏi nhịp của đoạn. Nghe cả bài thì thành mỗi
 * cảnh một người đọc.
 *
 * Ba thứ dưới đây chữa việc đó, mạnh dần:
 *
 *   previousText / nextText  — mô hình biết câu này nằm giữa hai câu nào, nên
 *                              nối được ngữ điệu qua chỗ cắt
 *   previousRequestIds       — nối thẳng vào chính lần đọc trước, giữ nguyên
 *                              trạng thái giọng
 *   seed                     — cùng đầu vào cho ra cùng đầu ra, không trôi
 */
export interface SpeakContext {
  previousText?: string;
  nextText?: string;
  previousRequestIds?: string[];
}

/**
 * Seed cố định.
 *
 * Không chỉ để lặp lại được. Nó còn khiến hai lần render cùng một kịch bản cho
 * ra đúng cùng một giọng — nếu không, sửa một chữ ở cảnh 5 rồi sinh lại là cả
 * video đổi sắc thái, và không ai hiểu vì sao.
 */
const ELEVEN_SEED = 20260730;

/* --------------------------- ElevenLabs --------------------------- */

export interface ElevenVoice {
  id: string;
  name: string;
  labels: Record<string, string>;
}

/** Giọng có sẵn trong tài khoản ElevenLabs. Dùng để đổ vào ô chọn giọng. */
export async function listElevenVoices(): Promise<ElevenVoice[]> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return [];

  const res = await fetch(`${ELEVEN_BASE}/voices`, {
    headers: { "xi-api-key": key },
  });
  if (!res.ok) {
    throw new Error(
      `ElevenLabs không trả được danh sách giọng (${res.status}): ${(await res.text()).slice(0, 300)}`,
    );
  }
  const data = (await res.json()) as {
    voices?: Array<{ voice_id: string; name: string; labels?: Record<string, string> }>;
  };
  return (data.voices ?? []).map((v) => ({
    id: v.voice_id,
    name: v.name,
    labels: v.labels ?? {},
  }));
}

/** Voice id của ElevenLabs là chuỗi 20 ký tự chữ-số; tên giọng Gemini thì không. */
const isElevenVoiceId = (s: string) => /^[A-Za-z0-9]{20}$/.test(s.trim());

let cachedDefaultVoice: string | null = null;

/**
 * Chọn giọng ElevenLabs.
 *
 * Thứ tự: giọng ghi trong hồ sơ → biến môi trường → giọng đầu tiên trong tài
 * khoản. Nấc cuối là thứ giữ đúng nguyên tắc "ít thao tác nhất": dán khoá vào
 * là đọc được ngay, chọn giọng cho vừa ý để sau.
 */
async function resolveElevenVoice(voiceName: string): Promise<string> {
  if (isElevenVoiceId(voiceName)) return voiceName.trim();

  const fromEnv = process.env.ELEVENLABS_VOICE_ID?.trim();
  if (fromEnv) return fromEnv;

  if (cachedDefaultVoice) return cachedDefaultVoice;

  const voices = await listElevenVoices();
  if (voices.length === 0) {
    throw new Error(
      "Tài khoản ElevenLabs chưa có giọng nào. Vào elevenlabs.io → Voices → thêm một giọng tiếng Việt, hoặc đặt ELEVENLABS_VOICE_ID trong .env.",
    );
  }
  cachedDefaultVoice = voices[0].id;
  return cachedDefaultVoice;
}

async function speakEleven(
  text: string,
  voiceName: string,
  ctx: SpeakContext,
): Promise<SpokenLine> {
  const key = process.env.ELEVENLABS_API_KEY!;
  const voiceId = await resolveElevenVoice(voiceName);

  // Xin thẳng PCM 24kHz thay vì MP3: đo được độ dài chính xác bằng phép chia
  // trên số byte, không phải giải mã file. Thời lượng cảnh phụ thuộc con số này
  // nên nó phải đúng tuyệt đối, không được xấp xỉ.
  const res = await fetch(
    `${ELEVEN_BASE}/text-to-speech/${voiceId}?output_format=pcm_${SAMPLE_RATE}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": key,
        "content-type": "application/json",
        accept: "audio/pcm",
      },
      body: JSON.stringify({
        text: text.trim(),
        model_id: ELEVEN_MODEL,
        language_code: ELEVEN_LANGUAGE,
        seed: ELEVEN_SEED,
        // Nối ngữ cảnh — chỉ gửi cho mô hình nhận được, xem MODELS_WITHOUT_CONTEXT.
        // Gửi cho v3 thì cả request bị từ chối 400, mất luôn cả câu.
        ...(modelUsesContext(ELEVEN_MODEL)
          ? {
              previous_text: ctx.previousText?.trim() || undefined,
              next_text: ctx.nextText?.trim() || undefined,
              previous_request_ids: ctx.previousRequestIds?.length
                ? ctx.previousRequestIds.slice(-3)
                : undefined,
            }
          : {}),
        voice_settings: {
          // Ổn định cao: video giới thiệu cần giọng đều giữa các cảnh. Để thấp
          // thì mỗi cảnh một sắc thái và ghép lại nghe như nhiều người đọc.
          stability: 0.68,
          similarity_boost: 0.85,
          // Style đẩy mô hình diễn cảm hơn, và cũng làm nó trôi khỏi giọng gốc
          // nhiều hơn. Với thuyết minh nối từ nhiều lần gọi, đều quan trọng hơn
          // biểu cảm — nên tắt hẳn.
          style: 0,
          use_speaker_boost: true,
        },
      }),
    },
  );

  if (!res.ok) {
    throw new Error(
      `ElevenLabs trả lỗi ${res.status}: ${(await res.text()).slice(0, 400)}`,
    );
  }

  const pcm = Buffer.from(await res.arrayBuffer());
  if (pcm.length === 0) throw new Error("ElevenLabs trả về file rỗng.");
  return {
    wav: pcmToWav(pcm),
    seconds: pcmSeconds(pcm),
    requestId: res.headers.get("request-id") ?? undefined,
  };
}

/**
 * Đọc CẢ BÀI trong một lần, rồi cắt theo mốc thời gian từng ký tự.
 *
 * Đây là cách đúng, và nó ra đời từ ba lỗi liên tiếp của cách cũ — gọi API
 * riêng cho từng cảnh:
 *
 *   1. Giọng không thống nhất. Mỗi lần gọi, mô hình tưởng mình đang đọc một bài
 *      riêng, nên năng lượng và ngữ điệu mỗi cảnh một khác.
 *   2. Câu ngắn lạc nhịp. "Và mang giải về." — bốn chữ — bị đọc thành một câu
 *      trần thuật hoàn chỉnh, lên giọng rồi rơi hẳn, lạc khỏi đoạn.
 *   3. Cắt cụt. `eleven_v3` vốn dành cho đoạn văn dài; đưa câu bốn mươi ký tự
 *      thì nó trả về audio hụt mất đuôi. Đo được: 11 trên 12 file kết thúc giữa
 *      lúc đang phát âm ở biên độ đầy.
 *
 * Ghép cả kịch bản thành một đoạn 679 ký tự thì mô hình có đủ ngữ cảnh, đọc
 * trọn vẹn, và vì là MỘT lần đọc nên giọng liền mạch theo đúng nghĩa đen —
 * không còn phải nối ngữ điệu bằng mẹo.
 *
 * Cắt lại theo `alignment`: API trả về thời điểm bắt đầu và kết thúc của TỪNG
 * ký tự, nên biết chính xác mỗi câu nằm ở đoạn nào. Ranh giới đặt vào GIỮA
 * khoảng lặng hai câu, nên không mất một âm nào và mỗi cảnh giữ được nhịp nghỉ
 * tự nhiên của người đọc.
 */
async function speakScriptEleven(
  lines: string[],
  voiceName: string,
): Promise<SpokenLine[]> {
  const key = process.env.ELEVENLABS_API_KEY!;
  const voiceId = await resolveElevenVoice(voiceName);

  // Vị trí từng câu trong đoạn ghép, để tra ngược ra mốc thời gian.
  const spans: Array<{ start: number; end: number } | null> = [];
  let joined = "";
  for (const line of lines) {
    const text = line.trim();
    if (!text) {
      spans.push(null);
      continue;
    }
    if (joined) joined += " ";
    spans.push({ start: joined.length, end: joined.length + text.length });
    joined += text;
  }

  const res = await fetch(
    `${ELEVEN_BASE}/text-to-speech/${voiceId}/with-timestamps?output_format=pcm_${SAMPLE_RATE}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": key,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        text: joined,
        model_id: ELEVEN_MODEL,
        language_code: ELEVEN_LANGUAGE,
        seed: ELEVEN_SEED,
        voice_settings: {
          stability: 0.68,
          similarity_boost: 0.85,
          style: 0,
          use_speaker_boost: true,
        },
      }),
    },
  );

  if (!res.ok) {
    throw new Error(
      `ElevenLabs trả lỗi ${res.status}: ${(await res.text()).slice(0, 400)}`,
    );
  }

  const payload = (await res.json()) as {
    audio_base64?: string;
    alignment?: {
      character_start_times_seconds?: number[];
      character_end_times_seconds?: number[];
    };
  };

  const pcm = Buffer.from(payload.audio_base64 ?? "", "base64");
  const starts = payload.alignment?.character_start_times_seconds;
  const ends = payload.alignment?.character_end_times_seconds;
  if (!pcm.length || !starts?.length || !ends?.length) {
    throw new Error("ElevenLabs không trả về mốc thời gian cho bài đọc.");
  }

  const total = pcmSeconds(pcm);
  const bytesPerSecond = (SAMPLE_RATE * CHANNELS * BITS_PER_SAMPLE) / 8;
  const at = (seconds: number) => {
    // Cắt đúng ranh giới mẫu, nếu không sẽ lệch nửa mẫu và sinh tiếng "tách".
    const raw = Math.round(seconds * SAMPLE_RATE) * (BITS_PER_SAMPLE / 8);
    return Math.min(Math.max(raw, 0), pcm.length);
  };

  // Ranh giới giữa các câu: điểm giữa khoảng lặng. Câu đầu lấy từ 0, câu cuối
  // lấy tới hết — không bỏ sót đoạn nào của bài đọc.
  const spoken = spans
    .map((span, index) => ({ span, index }))
    .filter((x): x is { span: { start: number; end: number }; index: number } =>
      Boolean(x.span),
    );

  const cuts: Array<{ from: number; to: number }> = [];
  for (let i = 0; i < spoken.length; i++) {
    const { span } = spoken[i];
    const from =
      i === 0
        ? 0
        : (ends[spoken[i - 1].span.end - 1] + starts[span.start]) / 2;
    const to =
      i === spoken.length - 1
        ? total
        : (ends[span.end - 1] + starts[spoken[i + 1].span.start]) / 2;
    cuts.push({ from, to });
  }

  const out: SpokenLine[] = lines.map(() => ({
    wav: Buffer.alloc(0),
    seconds: 0,
  }));
  spoken.forEach(({ index }, i) => {
    const slice = pcm.subarray(at(cuts[i].from), at(cuts[i].to));
    out[index] = {
      wav: pcmToWav(slice),
      seconds: slice.length / bytesPerSecond,
    };
  });
  return out;
}

/**
 * Sinh giọng cho cả kịch bản.
 *
 * Có ElevenLabs thì đọc một lần rồi cắt. Không có thì rơi về Gemini và đọc từng
 * câu — chấp nhận giọng kém liền mạch hơn, vì đó là phương án dự phòng.
 */
export async function speakScript(
  lines: string[],
  voiceName: string,
): Promise<SpokenLine[]> {
  if (process.env.ELEVENLABS_API_KEY)
    return speakScriptEleven(lines, voiceName);

  const out: SpokenLine[] = [];
  for (const line of lines) {
    out.push(
      line.trim()
        ? await speak(line, voiceName)
        : { wav: Buffer.alloc(0), seconds: 0 },
    );
  }
  return out;
}

/** Nhà cung cấp đang dùng — để giao diện nói rõ giọng đến từ đâu. */
export function ttsProvider(): "elevenlabs" | "gemini" | null {
  if (process.env.ELEVENLABS_API_KEY) return "elevenlabs";
  if (process.env.GEMINI_API_KEY) return "gemini";
  return null;
}

/**
 * Đọc một câu.
 *
 * Chỉ dẫn phong cách được đặt ngay trước lời thoại — Gemini TTS nhận hướng dẫn
 * bằng ngôn ngữ tự nhiên, và một câu mô tả nhịp đọc cho kết quả khác hẳn so với
 * đọc trơn.
 */
export async function speak(
  text: string,
  voiceName: string,
  ctx: SpeakContext = {},
  styleHint = "Đọc bằng giọng dẫn chuyện tự tin, ấm, nhịp vừa phải, rõ từng chữ, như thuyết minh video giới thiệu:",
): Promise<SpokenLine> {
  // ElevenLabs thắng nếu có khoá — xem ghi chú đầu file về giọng lơ lớ.
  // Chỉ dẫn phong cách KHÔNG gửi cho ElevenLabs: mô hình đó nhận sắc thái qua
  // voice_settings, còn chữ gửi lên thì nó đọc nguyên văn — dán câu hướng dẫn
  // vào là giọng đọc luôn cả câu hướng dẫn ra video.
  if (process.env.ELEVENLABS_API_KEY) return speakEleven(text, voiceName, ctx);

  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new MissingGeminiKeyError();

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify({
      model: TTS_MODEL,
      input: `${styleHint} ${text.trim()}`,
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [{ voice: voiceName }],
      },
    }),
  });

  const raw = await res.text();
  if (!res.ok) {
    throw new Error(
      `Gemini TTS trả lỗi ${res.status}: ${raw.slice(0, 400)}`,
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error(`Gemini TTS trả về nội dung không phải JSON: ${raw.slice(0, 200)}`);
  }

  const b64 = extractAudio(payload);
  if (!b64) {
    throw new Error(
      "Không tìm thấy dữ liệu audio trong phản hồi Gemini. Cấu trúc phản hồi: " +
        JSON.stringify(describeShape(payload)).slice(0, 900),
    );
  }

  const pcm = Buffer.from(b64, "base64");
  return { wav: pcmToWav(pcm), seconds: pcmSeconds(pcm) };
}
