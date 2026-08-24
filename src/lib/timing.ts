import type { Scene, SceneRole, Storyboard } from "./types";

/**
 * Nhịp đọc tiếng Việt cho giọng thuyết minh quảng cáo.
 *
 * Tiếng Việt đơn âm nên mỗi "chữ" cách nhau bởi khoảng trắng xấp xỉ một âm tiết.
 * 4,2 âm tiết/giây là nhịp đọc tự nhiên, có hồn — nhanh hơn nữa là giọng
 * quảng cáo thuốc, mất hết uy tín.
 */
export const SPEECH_SYLLABLES_PER_SECOND = 4.2;

/** Khoảng lặng đầu cảnh trước khi giọng vào. */
const LEAD_IN_SECONDS = 0.3;
/** Khoảng lặng cuối cảnh để lời đọc không bị cắt cụt khi chuyển cảnh. */
const TAIL_OUT_SECONDS = 0.5;

/**
 * Thời lượng mặc định cho cảnh câm (không lời đọc), theo vai trò.
 * Hook câm là cảnh "dừng ngón tay" — cần đủ ngắn để không mất người xem.
 */
const SILENT_SECONDS_BY_ROLE: Record<SceneRole, number> = {
  hook: 3,
  "dinh-vi": 3,
  "diem-manh": 3.5,
  "so-lieu": 4,
  "chung-thuc": 3.5,
  cta: 4,
};

/**
 * Trần thời lượng mỗi cảnh. Nguyên tắc dựng short-form: không cảnh nào quá 5
 * giây mà bên trong không có gì đổi. Cảnh số liệu được nới vì con số đếm nhảy
 * đã là chuyển động nội tại.
 */
const MAX_SECONDS_BY_ROLE: Record<SceneRole, number> = {
  hook: 4,
  "dinh-vi": 6,
  "diem-manh": 6.5,
  "so-lieu": 8,
  "chung-thuc": 7,
  cta: 6.5,
};

/**
 * Sàn thời lượng theo vai trò.
 *
 * Cảnh kêu gọi hành động cần lâu hơn lời đọc của nó: chữ và hotline mất khoảng
 * 1,2 giây để hiện xong, và người xem phải còn đủ thời gian đọc — nếu chỉ tính
 * theo số chữ thì cảnh cuối ngắn tới mức hotline vụt qua không kịp nhìn.
 */
const MIN_SECONDS_BY_ROLE: Record<SceneRole, number> = {
  hook: 1.8,
  "dinh-vi": 1.8,
  "diem-manh": 2.2,
  "so-lieu": 3.5,
  "chung-thuc": 2.5,
  cta: 4.2,
};

export function countSyllables(text: string): number {
  const cleaned = text
    .replace(/[.,!?;:—–…"'“”‘’()]/g, " ")
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

/** Số giây lời đọc cần, chưa tính khoảng lặng. */
export function speechSeconds(text: string): number {
  return countSyllables(text) / SPEECH_SYLLABLES_PER_SECOND;
}

/**
 * Suy thời lượng cảnh từ lời đọc — "giọng nháp" bằng phép tính thay vì bằng file.
 *
 * Đây là điểm khiến hình dựng trước không phải làm lại khi có giọng thật: thời
 * lượng đã khớp với độ dài lời đọc ngay từ đầu. Khi có file giọng thật, thay
 * bằng thời lượng đo được và đặt durationSource = "measured".
 */
export function framesForNarration(
  narration: string,
  role: SceneRole,
  fps: number,
  /**
   * Hệ số nhịp. Video 60 giây thở chậm hơn video 30 giây — cùng một lời đọc
   * nhưng cảnh được giữ lâu hơn một chút, người xem có thời gian nhìn hình.
   * Không đổi tốc độ đọc, chỉ nới sàn và trần thời lượng cảnh.
   */
  pace = 1,
): number {
  const syllables = countSyllables(narration);

  const seconds =
    syllables === 0
      ? SILENT_SECONDS_BY_ROLE[role] * pace
      : speechSeconds(narration) + LEAD_IN_SECONDS + TAIL_OUT_SECONDS;

  const clamped = Math.min(
    Math.max(seconds, MIN_SECONDS_BY_ROLE[role] * pace),
    MAX_SECONDS_BY_ROLE[role] * pace,
  );
  return Math.round(clamped * fps);
}

/**
 * Đặt lại thời lượng cho mọi cảnh máy được phép tính.
 *
 * Bỏ qua cảnh đã đo bằng giọng thật ("measured") và cảnh người dựng tự khoá
 * nhịp ("locked") — hai nguồn sự thật đó luôn thắng phép chia theo số chữ.
 */
export function retimeScenes(
  scenes: Scene[],
  fps: number,
  pace = 1,
): Scene[] {
  return scenes.map((scene) =>
    scene.durationSource === "measured" || scene.durationSource === "locked"
      ? scene
      : {
          ...scene,
          durationInFrames: framesForNarration(
            scene.narration,
            scene.role,
            fps,
            pace,
          ),
        },
  );
}

/**
 * Thời lượng cảnh khi ĐÃ CÓ file giọng thật.
 *
 * Không kẹp trần theo vai trò nữa — file giọng là sự thật, cảnh phải đủ dài để
 * chứa nó. Chỉ cộng thêm khoảng lặng đầu và cuối để lời không bị cắt cụt khi
 * chuyển cảnh.
 */
export function framesForAudio(seconds: number, fps: number): number {
  return Math.max(
    1,
    Math.round((seconds + LEAD_IN_SECONDS + TAIL_OUT_SECONDS) * fps),
  );
}

export function totalFrames(storyboard: Storyboard): number {
  const sum = storyboard.scenes.reduce((n, s) => n + s.durationInFrames, 0);
  // Remotion không chấp nhận composition dài 0 khung.
  return Math.max(sum, 1);
}

export function sceneStartFrames(storyboard: Storyboard): number[] {
  const starts: number[] = [];
  let cursor = 0;
  for (const scene of storyboard.scenes) {
    starts.push(cursor);
    cursor += scene.durationInFrames;
  }
  return starts;
}

export function formatSeconds(frames: number, fps: number): string {
  const total = frames / fps;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return m > 0
    ? `${m}:${s.toFixed(1).padStart(4, "0")}`
    : `${s.toFixed(1)}s`;
}

/**
 * Cảnh báo ngân sách chữ: lời đọc dài hơn trần thời lượng của vai trò thì giọng
 * thật sẽ bị cắt. Trả về chuỗi cảnh báo, hoặc null nếu vừa vặn.
 */
export function narrationWarning(scene: Scene, fps: number): string | null {
  const syllables = countSyllables(scene.narration);
  if (syllables === 0) return null;

  const needed =
    speechSeconds(scene.narration) + LEAD_IN_SECONDS + TAIL_OUT_SECONDS;
  const cap = MAX_SECONDS_BY_ROLE[scene.role];

  if (needed > cap) {
    const overflow = Math.ceil((needed - cap) * SPEECH_SYLLABLES_PER_SECOND);
    return `Dài quá ${overflow} chữ — giọng đọc sẽ bị cắt. Trần cảnh này là ${cap}s.`;
  }
  if (scene.durationInFrames / fps < needed - 0.05) {
    return "Thời lượng cảnh ngắn hơn lời đọc.";
  }
  return null;
}
