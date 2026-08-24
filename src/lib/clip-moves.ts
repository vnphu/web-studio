/**
 * Lệnh máy quay cho clip AI. **Thuần** — không đụng `node:fs`, không đụng env.
 *
 * Vì sao tách khỏi `clip.ts`: giao diện chọn lệnh phải chạy ở TRÌNH DUYỆT, còn
 * `clip.ts` đọc file bằng `node:fs` để nạp ảnh nguồn. Import `clip.ts` từ một
 * component `"use client"` làm webpack cố gói `node:fs` vào bundle trình duyệt
 * và cả trang chết với `UnhandledSchemeError`. Cùng lý do khiến
 * `fingerprint.ts` phải thuần: dấu vân giọng được tính ở cả hai phía.
 *
 * Ranh giới: file này chỉ chứa DỮ LIỆU và hàm thuần. Mọi thứ gọi mạng hay đọc
 * đĩa nằm ở `clip.ts`.
 *
 * ---
 *
 * Bảng này TÁCH khỏi `MOTIONS` trong types.ts, và đó là điểm quan trọng nhất.
 *
 * `MOTIONS` mô tả chuyển động CSS trên một tấm ảnh: phóng, thu, lia. Bảy lệnh
 * đó đều là máy quay ĐỨNG MỘT CHỖ, vì đó là toàn bộ những gì làm được với một
 * khung hình duy nhất — không có phép biến đổi nào trên một tấm ảnh phẳng cho
 * ra được cảnh máy đi theo người đang bước.
 *
 * Model sinh clip thì làm được, vì nó sinh khung hình mới. Nhóm thứ hai dưới
 * đây khai thác đúng chỗ đó. Trộn chúng vào `MOTIONS` là sai hai đường một lúc:
 * `Plate.tsx` sẽ phải diễn "đi theo người" bằng cách trượt một tấm ảnh, và
 * `guardMotionForResolution` sẽ hạ chúng xuống `still` vì ảnh không đủ lớn —
 * trong khi độ phân giải ảnh nguồn chẳng liên quan gì tới việc model sinh ra
 * cảnh gì.
 *
 * LUẬT MỘT LỆNH vẫn giữ: mỗi mục là ĐÚNG MỘT chuyển động. Ghép hai lệnh trong
 * một câu là hình giật và loạn — đây là lỗi kinh điển của công thức Jimeng.
 */

export interface ClipMove {
  id: string;
  label: string;
  /** Rỗng = suy từ `motion` của cảnh. */
  prompt: string;
  /** Cần có người trong khung mới có nghĩa. */
  needsPerson: boolean;
  hint: string;
}

export const CLIP_MOVES: ClipMove[] = [
  {
    id: "theo-canh",
    label: "Theo chuyển động của cảnh",
    prompt: "",
    needsPerson: false,
    hint: "Dùng đúng lệnh camera đã chọn ở cổng storyboard. Mặc định.",
  },
  {
    id: "dung-yen",
    label: "Máy đứng yên, vật thể động",
    prompt: "camera locked off on a tripod, completely still",
    needsPerson: false,
    hint: "Chỉ thứ trong khung chuyển động: tia lửa, phoi tiện, khói, người thao tác. An toàn nhất.",
  },
  {
    id: "tien-vao",
    label: "Tiến chậm vào",
    prompt: "camera slowly pushes in on a dolly track",
    needsPerson: false,
    hint: "Dồn mắt vào chủ thể. Hợp cảnh mở đầu.",
  },
  {
    id: "lui-mo-khung",
    label: "Lùi ra, mở khung",
    prompt: "camera slowly pulls back to reveal the wider space",
    needsPerson: false,
    hint: "Hé ra không gian rộng hơn. Hợp cảnh giới thiệu nơi làm việc.",
  },

  /* ------ Bốn lệnh dưới đây cần CÓ NGƯỜI trong ảnh nguồn ------ */

  {
    id: "nguoi-buoc-vao",
    label: "Người bước vào khung",
    prompt:
      "camera locked off, the person walks into frame from the side and stops, facing the camera",
    needsPerson: true,
    hint: "Rẻ và chắc nhất trong nhóm có người: máy không di chuyển nên không có gì để hỏng.",
  },
  {
    id: "theo-nguoi",
    label: "Máy đi ngang theo người",
    prompt:
      "camera tracks smoothly sideways alongside the walking person, keeping them at the same size in frame",
    needsPerson: true,
    hint: "Cảnh đi tham quan cổ điển. Giữ người ở cùng cỡ khung nên ít trôi mặt.",
  },
  {
    id: "theo-sau",
    label: "Máy theo sau, đi xuyên không gian",
    prompt:
      "camera follows the person from behind at shoulder height as they walk forward through the space",
    needsPerson: true,
    hint: "Cảm giác dẫn người xem đi vào. Thấy lưng nên gần như không bao giờ trôi mặt — chọn cái này khi mặt bị đổi ở các lệnh khác.",
  },
  {
    id: "vong-quanh",
    label: "Máy vòng quanh người",
    prompt:
      "camera arcs slowly around the person in a single continuous orbit",
    needsPerson: true,
    hint: "Đẹp nhất và dễ hỏng nhất — máy vòng qua góc chưa từng thấy nên model phải bịa, và đó là chỗ mặt bị đổi. Để dành cho một cảnh chủ lực.",
  },
];

export function getClipMove(id: string): ClipMove {
  return CLIP_MOVES.find((m) => m.id === id) ?? CLIP_MOVES[0];
}
