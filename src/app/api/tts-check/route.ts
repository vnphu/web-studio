import { NextResponse } from "next/server";
import { describeShape, TTS_MODEL } from "@/lib/tts";

/**
 * Route chẩn đoán: gọi Gemini TTS một câu ngắn và trả về CẤU TRÚC phản hồi
 * (đã rút gọn chuỗi dài) để biết dữ liệu audio nằm ở trường nào.
 *
 * Có route này vì tài liệu Gemini không phải lúc nào cũng khớp API thật, và
 * đoán mò tên trường thì mỗi lần Google đổi lại vỡ một lần.
 */
export async function GET() {
  const key = process.env.GEMINI_API_KEY;
  if (!key)
    return NextResponse.json(
      { error: "Chưa có GEMINI_API_KEY trong .env.local" },
      { status: 428 },
    );

  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/interactions",
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        model: TTS_MODEL,
        input: "Xin chào, đây là bản thử giọng.",
        response_format: { type: "audio" },
        generation_config: { speech_config: [{ voice: "Kore" }] },
      }),
    },
  );

  const raw = await res.text();
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json(
      { status: res.status, notJson: raw.slice(0, 800) },
      { status: 200 },
    );
  }

  return NextResponse.json({
    httpStatus: res.status,
    model: TTS_MODEL,
    shape: describeShape(payload),
  });
}
