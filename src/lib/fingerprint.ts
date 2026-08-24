/**
 * Dấu vân của một câu đã sinh giọng.
 *
 * Nằm riêng ở một file KHÔNG đụng tới process.env và KHÔNG gọi mạng, vì cả máy
 * chủ lẫn trình duyệt đều cần nó: máy chủ dùng để quyết định có gọi lại API
 * không, trình duyệt dùng để bật cảnh báo "giọng đã cũ" ngay lúc bạn vừa gõ
 * xong. Để nó trong tầng TTS thì mỗi lần giao diện muốn so một chuỗi lại kéo
 * theo cả mã gọi ElevenLabs vào bundle.
 *
 * Ba thành phần, và cả ba đều bắt buộc:
 *
 *   engine — nhà cung cấp + mô hình + thứ tiếng
 *   voice  — giọng
 *   text   — lời đọc
 *
 * Thiếu `engine` là lỗi đã xảy ra thật: đổi mô hình ElevenLabs để chữa việc đọc
 * sai thành tiếng Trung, nhưng dấu vân chỉ gồm giọng và lời nên vẫn khớp, và
 * hệ thống lặng lẽ dùng lại nguyên bộ file hỏng.
 */
export function narrationFingerprint(
  text: string,
  voice: string,
  engine: string,
): string {
  return `${engine}::${voice}::${text.trim()}`;
}

/**
 * Khoá của một câu KÈM hai câu bên cạnh nó.
 *
 * Câu trước và câu sau được gửi cho ElevenLabs làm ngữ cảnh, nên chúng thật sự
 * đổi âm thanh sinh ra — ngữ điệu một câu phụ thuộc chỗ nó đứng trong đoạn.
 * Vì vậy chúng phải nằm trong dấu vân: sửa lời cảnh 5 thì cảnh 4 và cảnh 6 cũng
 * phải được đọc lại, không thì hai chỗ nối sẽ gợn.
 *
 * Cảnh câm bị bỏ qua khi tìm hàng xóm — với người đọc, câu liền trước là câu có
 * tiếng gần nhất, không phải ô trống liền kề.
 */
export function narrationNeighbours(
  lines: string[],
  index: number,
): { previous: string; next: string } {
  return {
    previous: lines.slice(0, index).filter(Boolean).at(-1) ?? "",
    next: lines.slice(index + 1).find(Boolean) ?? "",
  };
}

/**
 * Động cơ này đọc cả bài trong một lần hay đọc từng câu?
 *
 * Suy từ chuỗi định danh động cơ, vì đó là thứ duy nhất cả máy chủ lẫn trình
 * duyệt đều có. `eleven_v3` đọc một lần rồi cắt theo mốc thời gian — nên âm
 * thanh của MỌI cảnh phụ thuộc TOÀN BỘ kịch bản, và sửa một chữ ở cảnh 5 thật
 * sự làm đổi cách đọc cảnh 1.
 */
export function engineReadsWholeScript(engine: string): boolean {
  return engine.includes("eleven_v3");
}

export function narrationContextKey(
  lines: string[],
  index: number,
  engine: string,
): string {
  if (engineReadsWholeScript(engine))
    return lines.filter(Boolean).join(" ");

  const line = lines[index] ?? "";
  const { previous, next } = narrationNeighbours(lines, index);
  return `${previous}|${line}|${next}`;
}
