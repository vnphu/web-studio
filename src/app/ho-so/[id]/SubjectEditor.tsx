"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Badge, Button, Card, Field } from "@/components/ui";
import { VISUAL_STYLES, getVisualStyle } from "@/lib/styles";
import {
  FRAMINGS,
  FRAMING_LABEL,
  SUBJECT_KINDS,
  SUBJECT_KIND_LABEL,
  type MediaAsset,
  type Subject,
} from "@/lib/types";

/** Nhãn ảnh giúp công thức tự chọn đúng hình cho đúng cảnh. */
const MEDIA_TAGS: Array<{ id: string; label: string; hint: string }> = [
  { id: "hook", label: "Mở đầu", hint: "Cảnh ăn hình nhất: tia lửa hàn, phoi tiện, cận cảnh nghề" },
  { id: "toan-canh", label: "Toàn cảnh", hint: "Xưởng, campus, văn phòng — cảnh rộng" },
  { id: "chi-tiet", label: "Chi tiết", hint: "Bàn tay thao tác, máy móc, sản phẩm" },
  { id: "nguoi", label: "Con người", hint: "Sinh viên, nhân viên đang làm việc" },
  // Nhãn này là thứ tầng sinh clip đọc để biết cảnh có người hay không, nên nó
  // phải chọn được bằng tay — không có nó thì lệnh "máy đi theo người" luôn kèm
  // cảnh báo sai.
  { id: "nhan-vat", label: "Nhân vật dẫn", hint: "Người dẫn của chuỗi nhật ký — dùng làm ảnh tham chiếu để giữ mặt qua các cảnh" },
  { id: "logo", label: "Logo", hint: "Logo trường, khoa, đối tác" },
];

/**
 * Khung xuất là 1080px ngang. Ken Burns phóng vào ảnh, nên ảnh nguồn phải lớn
 * hơn khung ít nhất 2 lần — đây là nguyên nhân số 1 khiến video template trông
 * rung và nhoè, và cũng là lỗi dễ sửa nhất nếu phát hiện sớm.
 */
const MIN_GOOD_WIDTH = 2000;

/** Giữ đồng bộ với VOICES trong src/lib/tts.ts (file đó chạy phía máy chủ). */
const VOICE_OPTIONS = [
  { id: "Kore", note: "Nữ, chắc chắn — hợp giọng dẫn tuyển sinh" },
  { id: "Puck", note: "Nam, tươi, nhịp nhanh" },
  { id: "Charon", note: "Nam, trầm, uy tín" },
  { id: "Aoede", note: "Nữ, nhẹ, thân thiện" },
  { id: "Leda", note: "Nữ, trẻ" },
  { id: "Fenrir", note: "Nam, mạnh" },
  { id: "Orus", note: "Nam, điềm đạm" },
  { id: "Enceladus", note: "Nam, thì thầm, hợp cảnh chậm" },
];

export function SubjectEditor({ initial }: { initial: Subject }) {
  const router = useRouter();
  const [s, setS] = useState<Subject>(initial);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadTag, setUploadTag] = useState("chi-tiet");
  const [uploading, setUploading] = useState(false);
  const [paste, setPaste] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const [making, setMaking] = useState(false);

  /* --------------------------- sinh ảnh bằng AI --------------------------- */
  const [genOpen, setGenOpen] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [genMode, setGenMode] = useState<"nhan-vat" | "canh" | "tu-do">(
    "nhan-vat",
  );
  const [genStyle, setGenStyle] = useState("tai-lieu");
  const [genPrompt, setGenPrompt] = useState("");
  const [genAction, setGenAction] = useState("");
  const [genSetting, setGenSetting] = useState("");
  const [genLight, setGenLight] = useState("");
  const [genRef, setGenRef] = useState("");
  const [genWalking, setGenWalking] = useState(false);

  const style = getVisualStyle(genStyle);
  /**
   * Ảnh giống ảnh chụp, dựng cho một tổ chức CÓ THẬT — đây là ca luật số 3 cấm.
   *
   * Chuỗi nhật ký (`series`) thì khác hẳn: nhân vật dẫn của một kênh nhật ký
   * không phải bằng chứng về bất cứ điều gì, không ai hiểu nhầm nó thành ảnh tư
   * liệu. Đó là lý do phép kiểm này gắn với `kind`, không gắn với `aiGenerated`.
   */
  const risky = style.photoreal && s.kind !== "series";

  /** Dán văn bản → Claude bóc ra và điền hết các ô. */
  async function extract() {
    setExtracting(true);
    setMsg("");
    setMissing([]);
    const res = await fetch(`/api/subjects/${s.id}/extract`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: paste }),
    });
    const data = await res.json();
    setExtracting(false);
    if (!res.ok) {
      setMsg(data.error ?? "Bóc thông tin thất bại.");
      return;
    }
    setS(data.subject);
    setMissing(data.missing ?? []);
    setPaste("");
    setMsg("Đã điền. Xem lại rồi lưu.");
    router.refresh();
  }

  /** Nhân bản hồ sơ cho tập kế tiếp — giữ nguyên phần dùng chung cả chuỗi. */
  async function nextEpisode() {
    setMaking(true);
    await fetch(`/api/subjects/${s.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(s),
    });
    const res = await fetch(`/api/subjects/${s.id}/next-episode`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      setMaking(false);
      setMsg(data.error ?? "Không tạo được tập kế tiếp.");
      return;
    }
    router.push(`/ho-so/${data.id}`);
  }

  /** Lưu hồ sơ rồi chạy trọn chuỗi ra một bản dựng xem được ngay. */
  async function makeVideo() {
    setMaking(true);
    setMsg("");
    await fetch(`/api/subjects/${s.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(s),
    });
    const res = await fetch("/api/quick", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subjectId: s.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMaking(false);
      setMsg(data.error ?? "Không tạo được bản dựng.");
      return;
    }
    router.push(`/du-an/${data.job.id}`);
  }

  const set = <K extends keyof Subject>(key: K, value: Subject[K]) =>
    setS((prev) => ({ ...prev, [key]: value }));

  async function save() {
    setSaving(true);
    setMsg("");
    const res = await fetch(`/api/subjects/${s.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(s),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setMsg(data.error ?? "Lưu thất bại.");
      return;
    }
    setS(data);
    setMsg("Đã lưu.");
    router.refresh();
    setTimeout(() => setMsg(""), 2500);
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    for (const file of Array.from(files)) {
      // Đo kích thước ở trình duyệt rồi gửi kèm — server không cần thư viện ảnh.
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
          resolve({ w: img.naturalWidth, h: img.naturalHeight });
          URL.revokeObjectURL(url);
        };
        img.onerror = () => resolve({ w: 0, h: 0 });
        img.src = url;
      });

      const form = new FormData();
      form.set("file", file);
      form.set("subjectId", s.id);
      form.set("tag", uploadTag);
      form.set("width", String(dims.w));
      form.set("height", String(dims.h));

      const res = await fetch("/api/upload", { method: "POST", body: form });
      if (res.ok) {
        const asset = (await res.json()) as MediaAsset;
        setS((prev) => ({ ...prev, media: [...prev.media, asset] }));
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function removeMedia(mediaId: string) {
    await fetch("/api/upload", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subjectId: s.id, mediaId }),
    });
    setS((prev) => ({
      ...prev,
      media: prev.media.filter((m) => m.id !== mediaId),
    }));
  }

  /** Sửa một thuộc tính của một ảnh trong kho — cách đặt khung, điểm nhìn. */
  function patchMedia(mediaId: string, patch: Partial<MediaAsset>) {
    setS((prev) => ({
      ...prev,
      media: prev.media.map((m) => (m.id === mediaId ? { ...m, ...patch } : m)),
    }));
  }

  /**
   * Sinh một ảnh vào kho.
   *
   * Chạy đồng bộ và người dùng đứng đợi — khoảng hai mươi giây. Cố ý không chạy
   * nền như sinh clip: thấy ngay kết quả thì quyết định sinh lại hay không dễ
   * hơn nhiều, và một ảnh rẻ hơn một clip hàng chục lần nên sinh lại không đau.
   */
  async function makeImage() {
    setGenBusy(true);
    setMsg("");
    const body: Record<string, unknown> = {
      mode: genMode,
      styleId: genStyle,
      tag: genMode === "nhan-vat" ? "nhan-vat" : uploadTag,
      forWalking: genWalking,
    };
    if (genMode === "canh") {
      body.action = genAction;
      body.setting = genSetting;
      body.light = genLight;
      if (genRef) body.referenceMediaId = genRef;
    } else {
      body.prompt = genPrompt;
    }

    const res = await fetch(`/api/subjects/${s.id}/anh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setGenBusy(false);
    if (!res.ok) {
      setMsg(data.error ?? "Không sinh được ảnh.");
      return;
    }
    setS((prev) => ({ ...prev, media: [...prev.media, data.asset] }));
    // Ảnh nhân vật vừa sinh trở thành ảnh tham chiếu mặc định cho các cảnh sau —
    // đó là toàn bộ cơ chế giữ cho nhân vật giống nhau qua các cảnh.
    if (genMode === "nhan-vat") {
      setGenRef(data.asset.id);
      setGenMode("canh");
    }
    setMsg(
      data.usedFallback
        ? `Đã sinh ảnh (model chính không trả ảnh, đã dùng ${data.modelUsed}).`
        : "Đã sinh ảnh. Ảnh đã vào kho — nhớ Lưu hồ sơ.",
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex items-start justify-between gap-6">
        <div>
          <Link
            href="/ho-so"
            className="text-xs text-[var(--color-muted)] hover:text-white"
          >
            ← Hồ sơ
          </Link>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight">
            {s.name || "Hồ sơ chưa đặt tên"}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {msg ? (
            <span className="text-xs text-[var(--color-muted)]">{msg}</span>
          ) : null}
          <Button onClick={save} disabled={saving || making}>
            {saving ? "Đang lưu…" : "Lưu hồ sơ"}
          </Button>
          <Button variant="accent" onClick={makeVideo} disabled={making}>
            {making ? "Đang dựng…" : "Làm video ngay →"}
          </Button>
        </div>
      </div>

      {/* --------------------- dán để điền tự động --------------------- */}
      <Card className="mb-4 p-6">
        <h2 className="mb-1 text-sm font-bold">Điền nhanh</h2>
        <p className="mb-3 text-xs leading-relaxed text-[var(--color-muted)]">
          Dán nguyên đoạn giới thiệu của khoa — từ website trường, bài đăng
          Facebook, hay tờ rơi tuyển sinh. Claude bóc ra và điền hết các ô bên
          dưới. Chỉ lấy thông tin CÓ trong văn bản, không tự đoán — riêng số
          liệu thì để trống nếu văn bản không ghi rõ con số.
        </p>
        <textarea
          rows={5}
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          placeholder="Dán vào đây…"
        />
        <div className="mt-3 flex items-center gap-3">
          <Button
            variant="primary"
            onClick={extract}
            disabled={extracting || !paste.trim()}
          >
            {extracting ? "Đang bóc…" : "Điền tự động"}
          </Button>
          <span className="text-xs text-[var(--color-muted)]">
            Không ghi đè ô bạn đã nhập tay.
          </span>
        </div>

        {missing.length > 0 ? (
          <div className="mt-4 rounded-lg border border-amber-900/50 bg-amber-950/25 px-3.5 py-3">
            <p className="mb-1.5 text-xs font-bold text-amber-300">
              Văn bản không có những thông tin này — cần bạn bổ sung:
            </p>
            <ul className="space-y-1 text-xs leading-relaxed text-amber-300/90">
              {missing.map((m, i) => (
                <li key={i}>· {m}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>

      {/* ---------------------- chuỗi tập nhật ký ---------------------- */}
      {s.kind === "series" ? (
        <Card className="mb-4 p-6">
          <div className="mb-1 flex items-center justify-between gap-4">
            <h2 className="text-sm font-bold">Tập này</h2>
            <Button size="sm" onClick={nextEpisode} disabled={making}>
              Tạo tập ngày {s.series.day + 1} →
            </Button>
          </div>
          <p className="mb-5 text-xs leading-relaxed text-[var(--color-muted)]">
            Người xem theo dõi <strong>tiến trình</strong>, không theo dõi bạn.
            Con số ngày chính là hook — nó là lời cam kết công khai, và người ta
            quay lại để xem bạn có bỏ cuộc không.
          </p>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Tên chuỗi">
              <input
                value={s.series.title}
                onChange={(e) =>
                  set("series", { ...s.series, title: e.target.value })
                }
                placeholder="100 ngày xây dựng kênh TikTok"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ngày thứ">
                <input
                  type="number"
                  min={1}
                  value={s.series.day}
                  onChange={(e) =>
                    set("series", {
                      ...s.series,
                      day: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                />
              </Field>
              <Field label="Tổng số ngày">
                <input
                  type="number"
                  min={1}
                  value={s.series.totalDays}
                  onChange={(e) =>
                    set("series", {
                      ...s.series,
                      totalDays: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                />
              </Field>
            </div>
          </div>

          <Field label="Chủ đề hôm nay">
            <input
              value={s.series.topic}
              onChange={(e) =>
                set("series", { ...s.series, topic: e.target.value })
              }
              placeholder="Tạo nền tảng để dựng video"
            />
          </Field>

          <ListEditor
            label="Hôm nay tôi đã làm gì"
            hint="Mỗi việc thành một cảnh. Cụ thể, có con số và tên thật — 'cải thiện nội dung' là rỗng, 'viết lại hook ba lần' mới là nhật ký."
            items={s.series.actions}
            onChange={(v) => set("series", { ...s.series, actions: v })}
            placeholder="Dựng xong khung dự án, chạy được video đầu tiên"
          />

          <Field
            label="Bài học hôm nay"
            hint="MỘT bài học duy nhất. Nhồi ba bài vào bốn mươi lăm giây là người xem không nhớ được gì. Nói cả chỗ làm sai — nhật ký toàn thắng lợi không ai tin."
          >
            <textarea
              rows={2}
              value={s.series.lesson}
              onChange={(e) =>
                set("series", { ...s.series, lesson: e.target.value })
              }
              placeholder="Tôi mất nửa ngày chọn công cụ, đáng ra nên bắt tay làm rồi sửa sau."
            />
          </Field>

          <Field
            label="Ngày mai làm gì"
            hint="Câu nhử — cơ chế duy nhất kéo người xem quay lại. Đừng kết bằng lời chào."
          >
            <input
              value={s.series.tomorrow}
              onChange={(e) =>
                set("series", { ...s.series, tomorrow: e.target.value })
              }
              placeholder="Quay thử cảnh đầu tiên và xem nó tệ tới đâu"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Số liệu tiến trình" hint="Để trống nếu chưa có.">
              <input
                value={s.series.metric}
                onChange={(e) =>
                  set("series", { ...s.series, metric: e.target.value })
                }
                placeholder="0"
              />
            </Field>
            <Field label="Nhãn số liệu">
              <input
                value={s.series.metricLabel}
                onChange={(e) =>
                  set("series", { ...s.series, metricLabel: e.target.value })
                }
                placeholder="người theo dõi"
              />
            </Field>
          </div>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* ---------------------------- Cơ bản ---------------------------- */}
        <Card className="p-6">
          <h2 className="mb-5 text-sm font-bold">Thông tin cơ bản</h2>

          <Field label="Loại đối tượng">
            <select
              value={s.kind}
              onChange={(e) =>
                set("kind", e.target.value as Subject["kind"])
              }
            >
              {SUBJECT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {SUBJECT_KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Tên" hint="Ví dụ: Cơ khí">
            <input
              value={s.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Cơ khí"
            />
          </Field>

          <Field label="Thuộc" hint="Ví dụ: Trường Cao đẳng Xây dựng số 1">
            <input
              value={s.parentName}
              onChange={(e) => set("parentName", e.target.value)}
              placeholder="Trường Cao đẳng Xây dựng số 1"
            />
          </Field>

          <Field
            label="Thông điệp lõi"
            hint="Một câu duy nhất người xem phải nhớ được sau khi xem xong."
          >
            <input
              value={s.tagline}
              onChange={(e) => set("tagline", e.target.value)}
              placeholder="Học một cái nghề, không phải một cái bằng"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Thời gian học" hint="Ví dụ: 2,5 năm">
              <input
                value={s.duration}
                onChange={(e) => set("duration", e.target.value)}
                placeholder="2,5 năm"
              />
            </Field>
            <Field label="Tỉ lệ thực hành" hint="Ví dụ: 70%">
              <input
                value={s.practiceRatio}
                onChange={(e) => set("practiceRatio", e.target.value)}
                placeholder="70%"
              />
            </Field>
          </div>

          <ListEditor
            label="Thiết bị"
            hint="Máy móc thật trong xưởng. Cụ thể hơn tính từ."
            items={s.equipment}
            onChange={(v) => set("equipment", v)}
            placeholder="Máy CNC"
          />
        </Card>

        {/* --------------------------- Nội dung --------------------------- */}
        <Card className="p-6">
          <h2 className="mb-5 text-sm font-bold">Nội dung thuyết phục</h2>

          <label>Điểm mạnh</label>
          <p className="mb-3 text-xs leading-relaxed text-[var(--color-muted)]">
            Mỗi điểm mạnh thành một cảnh. Tiêu đề là chữ lớn trên màn hình, mô
            tả là lời đọc.
          </p>
          <div className="mb-5 space-y-2.5">
            {s.highlights.map((h, i) => (
              <div
                key={i}
                className="rounded-xl border border-[var(--color-line)] p-3"
              >
                <input
                  value={h.label}
                  onChange={(e) => {
                    const next = [...s.highlights];
                    next[i] = { ...h, label: e.target.value };
                    set("highlights", next);
                  }}
                  placeholder="Chạm máy từ học kỳ đầu"
                  className="mb-2"
                />
                <textarea
                  rows={2}
                  value={h.detail}
                  onChange={(e) => {
                    const next = [...s.highlights];
                    next[i] = { ...h, detail: e.target.value };
                    set("highlights", next);
                  }}
                  placeholder="Bạn vào xưởng ngay từ học kỳ đầu tiên."
                />
                <button
                  onClick={() =>
                    set(
                      "highlights",
                      s.highlights.filter((_, j) => j !== i),
                    )
                  }
                  className="mt-2 text-xs text-red-400 hover:text-red-300"
                >
                  Xoá điểm mạnh này
                </button>
              </div>
            ))}
            <Button
              size="sm"
              onClick={() =>
                set("highlights", [...s.highlights, { label: "", detail: "" }])
              }
            >
              + Thêm điểm mạnh
            </Button>
          </div>

          <StatsEditor
            stats={s.stats}
            onChange={(v) => set("stats", v)}
            hasPartners={s.partners.length > 0}
          />

          <ListEditor
            label="Doanh nghiệp đã tuyển sinh viên"
            hint="Cụ thể, kiểm chứng được — và là phương án thay thế tốt khi chưa có số liệu."
            items={s.partners}
            onChange={(v) => set("partners", v)}
            placeholder="Thaco"
          />

          <ListEditor
            label="Ra trường làm gì"
            hint="Vị trí công việc cụ thể sau tốt nghiệp. Đây là một trong bốn câu hỏi lớn nhất của học sinh lớp 12 — bản 60 giây dành hẳn một cảnh cho nó."
            items={s.careers}
            onChange={(v) => set("careers", v)}
            placeholder="Vận hành máy CNC"
          />
        </Card>

        {/* --------------------- Chi tiết cho bản 60 giây --------------------- */}
        <Card className="p-6">
          <h2 className="mb-1 text-sm font-bold">Nội dung cho bản 60 giây</h2>
          <p className="mb-5 text-xs leading-relaxed text-[var(--color-muted)]">
            Một phút cần nội dung thật, không phải kéo dãn. Những mục dưới đây
            là phần bù thời lượng có sức thuyết phục — thiếu chúng thì công
            thức 60 giây sẽ ra video ngắn hơn dự kiến.
          </p>

          <Field
            label="Cách xét tuyển"
            hint="Ví dụ: Xét hồ sơ, không thi tuyển. Tuyển sinh nhiều đợt trong năm."
          >
            <input
              value={s.admission}
              onChange={(e) => set("admission", e.target.value)}
              placeholder="Xét hồ sơ, không thi tuyển."
            />
          </Field>

          <Field
            label="Học phí"
            hint="Chỉ điền khi có con số chính thức. Để trống thì cảnh này tự bỏ."
          >
            <input
              value={s.tuition}
              onChange={(e) => set("tuition", e.target.value)}
              placeholder="—"
            />
          </Field>

          <label>Lời cựu sinh viên</label>
          <p className="mb-2.5 text-xs leading-relaxed text-[var(--color-muted)]">
            Cảnh thuyết phục nhất trong video tuyển sinh, vì đây là người thật
            nói chứ không phải trường tự nói về mình. Phải là lời có thật —
            đừng viết thay.
          </p>
          <textarea
            rows={3}
            value={s.testimonial.quote}
            onChange={(e) =>
              set("testimonial", { ...s.testimonial, quote: e.target.value })
            }
            placeholder="Em ra trường là có việc luôn, không phải chờ."
            className="mb-2"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              value={s.testimonial.author}
              onChange={(e) =>
                set("testimonial", { ...s.testimonial, author: e.target.value })
              }
              placeholder="Tên"
            />
            <input
              value={s.testimonial.role}
              onChange={(e) =>
                set("testimonial", { ...s.testimonial, role: e.target.value })
              }
              placeholder="Khoá 2020, đang làm tại…"
            />
          </div>
        </Card>

        {/* ------------------------- Kêu gọi + brand ------------------------- */}
        <Card className="p-6">
          <h2 className="mb-5 text-sm font-bold">Kêu gọi hành động</h2>
          <Field label="Câu chốt">
            <input
              value={s.ctaLine}
              onChange={(e) => set("ctaLine", e.target.value)}
              placeholder="Khoa Cơ khí. Tuyển sinh đang mở."
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Hotline">
              <input
                value={s.hotline}
                onChange={(e) => set("hotline", e.target.value)}
                placeholder="0123 456 789"
              />
            </Field>
            <Field label="Website">
              <input
                value={s.website}
                onChange={(e) => set("website", e.target.value)}
                placeholder="truong.edu.vn"
              />
            </Field>
          </div>

          <h2 className="mb-1 mt-6 text-sm font-bold">Giọng đọc</h2>
          <p className="mb-3 text-xs leading-relaxed text-[var(--color-muted)]">
            Giọng Gemini dùng cho mọi video của đối tượng này. Chọn một giọng và
            giữ nguyên — nhất quán giọng trên cả loạt video quan trọng hơn việc
            giọng nào hay hơn.
          </p>
          <Field label="Giọng">
            <select
              value={s.voiceName}
              onChange={(e) => set("voiceName", e.target.value)}
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} — {v.note}
                </option>
              ))}
            </select>
          </Field>

          <h2 className="mb-4 mt-6 text-sm font-bold">Bộ nhận diện</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Màu chính">
              <div className="flex gap-2">
                <input
                  type="color"
                  value={s.brand.primary}
                  onChange={(e) =>
                    set("brand", { ...s.brand, primary: e.target.value })
                  }
                  className="h-10 w-14 shrink-0 p-1"
                />
                <input
                  value={s.brand.primary}
                  onChange={(e) =>
                    set("brand", { ...s.brand, primary: e.target.value })
                  }
                />
              </div>
            </Field>
            <Field label="Màu nhấn">
              <div className="flex gap-2">
                <input
                  type="color"
                  value={s.brand.accent}
                  onChange={(e) =>
                    set("brand", { ...s.brand, accent: e.target.value })
                  }
                  className="h-10 w-14 shrink-0 p-1"
                />
                <input
                  value={s.brand.accent}
                  onChange={(e) =>
                    set("brand", { ...s.brand, accent: e.target.value })
                  }
                />
              </div>
            </Field>
          </div>
        </Card>

        {/* ----------------------------- Kho ảnh ----------------------------- */}
        <Card className="p-6">
          <h2 className="mb-1 text-sm font-bold">Kho ảnh</h2>
          <p className="mb-4 text-xs leading-relaxed text-[var(--color-muted)]">
            Ảnh thật luôn thắng ảnh AI vẽ — vừa đúng sự thật, vừa thuyết phục
            hơn. Ảnh cần rộng ít nhất {MIN_GOOD_WIDTH}px vì chuyển động camera
            sẽ phóng vào ảnh.
          </p>

          <div className="mb-4 flex flex-wrap gap-1.5">
            {MEDIA_TAGS.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.hint}
                onClick={() => setUploadTag(t.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  uploadTag === t.id
                    ? "border-[var(--color-brand)] bg-[var(--color-panel-2)] text-white"
                    : "border-[var(--color-line)] text-[var(--color-muted)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            disabled={uploading}
            onChange={(e) => upload(e.target.files)}
            className="mb-4 text-xs"
          />
          {uploading ? (
            <p className="mb-3 text-xs text-[var(--color-muted)]">
              Đang tải ảnh lên…
            </p>
          ) : null}

          <div className="grid grid-cols-3 gap-2.5">
            {s.media.map((m) => {
              const low = m.width < MIN_GOOD_WIDTH;
              return (
                <div key={m.id} className="group relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={m.url}
                    alt={m.caption}
                    className="aspect-[3/4] w-full rounded-lg border border-[var(--color-line)] object-cover"
                  />
                  <div className="absolute left-1.5 top-1.5 flex flex-col items-start gap-1">
                    <Badge tone={low ? "warn" : "good"}>
                      {m.width}×{m.height}
                    </Badge>
                    {m.aiGenerated ? <Badge tone="warn">AI</Badge> : null}
                  </div>
                  <button
                    onClick={() => removeMedia(m.id)}
                    className="absolute right-1.5 top-1.5 rounded-md bg-black/70 px-2 py-0.5 text-xs text-red-300 opacity-0 transition group-hover:opacity-100"
                  >
                    Xoá
                  </button>
                  <p className="mt-1 truncate text-[11px] text-[var(--color-muted)]">
                    {MEDIA_TAGS.find((t) => t.id === m.tag)?.label ?? m.tag}
                  </p>
                  {/*
                    Cách đặt khung, ghi đè được bằng tay.
                    `resolveFraming` chọn tự động theo độ phân giải thật và gần
                    như luôn đúng — nhưng nó chỉ biết số pixel, không biết trong
                    ảnh có gì. Một tấm ảnh rộng đủ để tràn khung mà chủ thể nằm
                    lệch hẳn sang mép thì cắt về 9:16 là mất chủ thể, và lúc đó
                    cửa sổ phim đẹp hơn dù phép toán nói ngược lại.
                  */}
                  <select
                    value={m.framing}
                    onChange={(e) =>
                      patchMedia(m.id, {
                        framing: e.target.value as MediaAsset["framing"],
                      })
                    }
                    className="mt-1 !py-1 !text-[10px]"
                  >
                    {FRAMINGS.map((f) => (
                      <option key={f} value={f}>
                        {FRAMING_LABEL[f]}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

          {s.media.some((m) => m.width < MIN_GOOD_WIDTH) ? (
            <p className="mt-4 rounded-lg border border-amber-900/50 bg-amber-950/30 px-3.5 py-2.5 text-xs leading-relaxed text-amber-300">
              Có ảnh nhỏ hơn {MIN_GOOD_WIDTH}px. Chuyển động camera sẽ làm những
              ảnh này bị rỗ và nhấp nháy. Thay bằng ảnh gốc độ phân giải cao,
              hoặc để những ảnh đó cho cảnh đứng yên.
            </p>
          ) : null}

          {/* --------------------------- sinh ảnh AI --------------------------- */}
          <div className="mt-5 border-t border-[var(--color-line)] pt-4">
            {!genOpen ? (
              <button
                type="button"
                onClick={() => setGenOpen(true)}
                className="text-xs font-semibold text-[var(--color-brand)] hover:underline"
              >
                Sinh ảnh bằng AI — tạo nhân vật dẫn, giữ mặt qua các cảnh…
              </button>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">Sinh ảnh bằng AI</h3>
                  <button
                    type="button"
                    onClick={() => setGenOpen(false)}
                    className="text-xs text-[var(--color-muted)] hover:text-white"
                  >
                    Đóng
                  </button>
                </div>

                <div className="flex gap-1.5">
                  {(
                    [
                      ["nhan-vat", "Nhân vật"],
                      ["canh", "Cảnh có nhân vật đó"],
                      ["tu-do", "Tự do"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setGenMode(id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        genMode === id
                          ? "border-[var(--color-brand)] bg-[var(--color-panel-2)] text-white"
                          : "border-[var(--color-line)] text-[var(--color-muted)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div>
                  <label>Phong cách hình</label>
                  <select
                    value={genStyle}
                    onChange={(e) => setGenStyle(e.target.value)}
                  >
                    {VISUAL_STYLES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
                    {style.note}
                  </p>
                </div>

                {/*
                  Cảnh báo này là chỗ luật số 3 được thi hành, và nó ngược với
                  trực giác nên phải nói rõ: phong cách KHÔNG giống ảnh chụp thì
                  AN TOÀN HƠN. Nhãn `aiGenerated` chỉ ghi rằng ảnh do máy sinh —
                  nó không nói ảnh có bị người xem đọc thành bằng chứng hay
                  không, và đó mới là điều gây hại.
                */}
                {risky ? (
                  <p className="rounded-lg border border-red-900/50 bg-red-950/30 px-3.5 py-2.5 text-xs leading-relaxed text-red-300">
                    “{style.label}” cho ra ảnh giống ảnh chụp, và hồ sơ này là một{" "}
                    {SUBJECT_KIND_LABEL[s.kind].toLowerCase()} có thật. Dựng ra
                    cơ sở vật chất hay sinh viên bằng AI rồi để nó chạy như ảnh tư
                    liệu là bịa bằng hình — phụ huynh đến thăm trường, không thấy
                    cái xưởng đó, và đó là thiệt hại thật.
                    <br />
                    <br />
                    Nếu chưa có ảnh thật, chọn một phong cách vẽ (hoạt hoạ, ký
                    hoạ, 3D). Mắt người tự phân loại được là hình minh hoạ, nên nó
                    không giả vờ làm bằng chứng.
                  </p>
                ) : null}

                {genMode === "canh" ? (
                  <>
                    <div>
                      <label>Ảnh tham chiếu — thứ giữ cho mặt không đổi</label>
                      <select
                        value={genRef}
                        onChange={(e) => setGenRef(e.target.value)}
                      >
                        <option value="">— Không dùng tham chiếu —</option>
                        {s.media.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.caption || m.id}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
                        Không có tham chiếu thì mỗi cảnh ra một người khác, và
                        chuỗi nhật ký mất luôn nhân vật dẫn. Sinh “Nhân vật” trước
                        một lần, rồi trỏ mọi cảnh sau về đúng tấm đó.
                      </p>
                    </div>
                    <div>
                      <label>Nhân vật đang làm gì</label>
                      <input
                        value={genAction}
                        onChange={(e) => setGenAction(e.target.value)}
                        placeholder="Đang ngồi dựng video trước màn hình"
                      />
                    </div>
                    <div>
                      <label>Ở đâu</label>
                      <input
                        value={genSetting}
                        onChange={(e) => setGenSetting(e.target.value)}
                        placeholder="một góc phòng làm việc nhỏ, có cửa sổ bên trái"
                      />
                    </div>
                    <div>
                      <label>Ánh sáng — để trống cũng được</label>
                      <input
                        value={genLight}
                        onChange={(e) => setGenLight(e.target.value)}
                        placeholder="Nắng chiều qua cửa sổ, ngược sáng nhẹ"
                      />
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
                        Một dòng tả ánh sáng ăn đứt mười tính từ — đây là thứ tác
                        động lớn nhất tới chất lượng ảnh ra.
                      </p>
                    </div>
                  </>
                ) : (
                  <div>
                    <label>
                      {genMode === "nhan-vat"
                        ? "Mô tả nhân vật — viết một lần, dùng lại nguyên văn mọi cảnh"
                        : "Câu lệnh thô, gửi thẳng cho model"}
                    </label>
                    <textarea
                      rows={3}
                      value={genPrompt}
                      onChange={(e) => setGenPrompt(e.target.value)}
                      placeholder={
                        genMode === "nhan-vat"
                          ? "Người đàn ông Việt Nam khoảng ba mươi tuổi, tóc ngắn, áo thun xám, vẻ mặt điềm đạm"
                          : "Tả thẳng cảnh muốn có. Không có ảnh tham chiếu nên đừng dùng cho nhân vật."
                      }
                    />
                    {genMode === "nhan-vat" ? (
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
                        Chỗ dễ sai nhất là mô tả lại nhân vật bằng lời khác ở mỗi
                        cảnh — model hiểu thành người khác. Câu này và ảnh tham
                        chiếu là hai nửa của cùng một cơ chế.
                      </p>
                    ) : null}
                  </div>
                )}

                {genMode !== "tu-do" ? (
                  <label className="flex items-start gap-2 text-xs leading-relaxed text-[var(--color-muted)]">
                    <input
                      type="checkbox"
                      checked={genWalking}
                      onChange={(e) => setGenWalking(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Ảnh này để làm clip có người đi lại.{" "}
                      <span className="text-[var(--color-muted)]">
                        Dựng ảnh toàn thân, thấy cả chân và sàn, chừa chỗ hai bên.
                        Lệnh máy quay đi theo người cần đúng những thứ đó — đưa
                        ảnh nửa người vào thì model phải bịa phần dưới, và phần
                        bịa đổi theo từng khung.
                      </span>
                    </span>
                  </label>
                ) : null}

                <div className="flex items-center gap-3">
                  <Button
                    variant="accent"
                    size="sm"
                    onClick={makeImage}
                    disabled={genBusy}
                  >
                    {genBusy ? "Đang sinh… khoảng 20 giây" : "Sinh ảnh"}
                  </Button>
                  <span className="text-xs text-[var(--color-muted)]">
                    Ảnh sinh ra vào kho với nhãn AI vĩnh viễn, không có nút gỡ.
                  </span>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ---------------------------- thành phần con ---------------------------- */

function ListEditor({
  label,
  hint,
  items,
  onChange,
  placeholder,
}: {
  label: string;
  hint?: string;
  items: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
}) {
  return (
    <div className="mb-4">
      <label>{label}</label>
      {hint ? (
        <p className="mb-2 text-xs leading-relaxed text-[var(--color-muted)]">
          {hint}
        </p>
      ) : null}
      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="flex gap-2">
            <input
              value={item}
              placeholder={placeholder}
              onChange={(e) => {
                const next = [...items];
                next[i] = e.target.value;
                onChange(next);
              }}
            />
            <button
              onClick={() => onChange(items.filter((_, j) => j !== i))}
              className="shrink-0 rounded-lg border border-[var(--color-line)] px-3 text-xs text-red-400"
            >
              Xoá
            </button>
          </div>
        ))}
        <Button size="sm" onClick={() => onChange([...items, ""])}>
          + Thêm
        </Button>
      </div>
    </div>
  );
}

function StatsEditor({
  stats,
  onChange,
  hasPartners,
}: {
  stats: Subject["stats"];
  onChange: (v: Subject["stats"]) => void;
  hasPartners: boolean;
}) {
  return (
    <div className="mb-5">
      <label>Số liệu</label>
      <div className="mb-3 rounded-lg border border-amber-900/50 bg-amber-950/25 px-3.5 py-2.5 text-xs leading-relaxed text-amber-300">
        Chỉ điền số do trường/doanh nghiệp cung cấp và kiểm chứng được. Người
        xem là học sinh và phụ huynh đang ra quyết định về tiền bạc và tương
        lai — con số sai gây hại thật, và nếu bị phát hiện thì mất nhiều hơn
        được.
        {stats.length === 0 && hasPartners
          ? " Đang để trống: hệ thống sẽ tự thay bằng cảnh logo doanh nghiệp."
          : ""}
      </div>

      <div className="space-y-2">
        {stats.map((st, i) => (
          <div
            key={i}
            className="rounded-xl border border-[var(--color-line)] p-3"
          >
            <div className="mb-2 grid grid-cols-[1fr_80px] gap-2">
              <input
                type="number"
                value={st.value}
                onChange={(e) => {
                  const next = [...stats];
                  next[i] = { ...st, value: Number(e.target.value) };
                  onChange(next);
                }}
                placeholder="95"
              />
              <input
                value={st.unit}
                onChange={(e) => {
                  const next = [...stats];
                  next[i] = { ...st, unit: e.target.value };
                  onChange(next);
                }}
                placeholder="%"
              />
            </div>
            <input
              value={st.label}
              onChange={(e) => {
                const next = [...stats];
                next[i] = { ...st, label: e.target.value };
                onChange(next);
              }}
              placeholder="có việc làm trong 6 tháng"
            />
            <button
              onClick={() => onChange(stats.filter((_, j) => j !== i))}
              className="mt-2 text-xs text-red-400 hover:text-red-300"
            >
              Xoá số liệu này
            </button>
          </div>
        ))}
        <Button
          size="sm"
          onClick={() => onChange([...stats, { value: 0, unit: "%", label: "" }])}
        >
          + Thêm số liệu đã xác minh
        </Button>
      </div>
    </div>
  );
}
