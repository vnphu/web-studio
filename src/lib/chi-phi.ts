import { ELEVEN_MODEL } from "./tts";
import type { Spend } from "./types";

/**
 * Quy chi phí đã tiêu ra tiền.
 *
 * Nguyên tắc: KHÔNG cắm cứng đơn giá. Gói cước đổi, khuyến mãi đổi, thuế đổi —
 * một con số chép tay vào code sẽ sai âm thầm và không ai phát hiện. Đơn giá
 * lấy từ chính hoá đơn kỳ tới của tài khoản, chia cho hạn mức kỳ đó.
 */

/**
 * Credit tiêu trên mỗi ký tự, theo mô hình.
 *
 * Đo bằng cách gọi thật rồi đọc chênh lệch bộ đếm của tài khoản: 151 ký tự trừ
 * 128 credit trên `eleven_v3`. Không phải 1,0 như tên gọi "character_count" gợi
 * ý — khoảng trắng và dấu câu không bị tính đủ.
 */
const CREDITS_PER_CHAR: Record<string, number> = {
  eleven_v3: 0.85,
  eleven_turbo_v2_5: 1,
  eleven_flash_v2_5: 0.5,
};

export function creditsPerChar(model: string): number {
  return CREDITS_PER_CHAR[model] ?? 1;
}

export interface Account {
  tier: string;
  used: number;
  limit: number;
  /** Tiền của kỳ tới, đã gồm thuế. */
  invoiceUsd: number;
  /** Tiền chưa thuế — dùng để suy đơn giá mỗi credit. */
  subtotalUsd: number;
  usdPerCredit: number;
  resetAt: string;
}

/** Đọc hạn mức và hoá đơn thật từ ElevenLabs. */
export async function fetchAccount(): Promise<Account | null> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return null;

  const res = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
    headers: { "xi-api-key": key },
    cache: "no-store",
  });
  if (!res.ok) return null;

  const d = (await res.json()) as {
    tier?: string;
    character_count?: number;
    character_limit?: number;
    next_character_count_reset_unix?: number;
    next_invoice?: { amount_due_cents?: number; subtotal_cents?: number };
  };

  const limit = d.character_limit ?? 0;
  const subtotalUsd = (d.next_invoice?.subtotal_cents ?? 0) / 100;

  return {
    tier: d.tier ?? "",
    used: d.character_count ?? 0,
    limit,
    invoiceUsd: (d.next_invoice?.amount_due_cents ?? 0) / 100,
    subtotalUsd,
    usdPerCredit: limit > 0 ? subtotalUsd / limit : 0,
    resetAt: d.next_character_count_reset_unix
      ? new Date(d.next_character_count_reset_unix * 1000).toISOString()
      : "",
  };
}

export interface JobCost {
  ttsCharacters: number;
  ttsCredits: number;
  ttsUsd: number | null;
  ttsCalls: number;
  clipCount: number;
  /** Tổng chi phí clip quy theo bậc rẻ nhất — "bằng mấy lượt Seedance". */
  clipUnits: number;
}

/**
 * Chi phí của một bản dựng.
 *
 * Clip AI trả về SỐ LƯỢT quy đổi chứ không trả về tiền: fal.ai tính theo giây
 * video và theo model, và không có đường nào đọc đơn giá đó qua API. Chép giá
 * vào code là mời một con số sai nằm im trong đó, nên ở đây chỉ đếm lượt và nói
 * rõ nó bằng mấy lần bậc rẻ nhất — phần tiền tra ở bảng điều khiển fal.
 */
/**
 * Cộng sổ của mọi bản dựng.
 *
 * Dùng cho con số trên header. Cố ý cộng từ sổ của từng bản dựng chứ không đọc
 * thẳng bộ đếm tài khoản: bộ đếm tài khoản gộp cả những lần thử nghiệm ngoài
 * studio, còn đây phải trả lời đúng câu "studio này đã tiêu bao nhiêu".
 */
export function totalSpend(spends: Spend[]): Spend {
  return {
    ttsCharacters: spends.reduce((n, s) => n + s.ttsCharacters, 0),
    ttsCalls: spends.reduce((n, s) => n + s.ttsCalls, 0),
    ttsModel: spends.find((s) => s.ttsModel)?.ttsModel ?? "",
    clips: spends.flatMap((s) => s.clips),
  };
}

export function jobCost(spend: Spend, account: Account | null): JobCost {
  const model = spend.ttsModel || ELEVEN_MODEL;
  const credits = Math.round(spend.ttsCharacters * creditsPerChar(model));

  return {
    ttsCharacters: spend.ttsCharacters,
    ttsCredits: credits,
    ttsUsd: account ? credits * account.usdPerCredit : null,
    ttsCalls: spend.ttsCalls,
    clipCount: spend.clips.length,
    clipUnits: spend.clips.reduce((n, c) => n + (c.costX || 1), 0),
  };
}
