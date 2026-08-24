"use client";

import { Player, type PlayerRef } from "@remotion/player";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Card } from "@/components/ui";
import { Timeline } from "./Timeline";
import {
  narrationContextKey,
  narrationFingerprint,
} from "@/lib/fingerprint";
import { ShortVideo } from "@/remotion/ShortVideo";
import {
  countSyllables,
  formatSeconds,
  narrationWarning,
  retimeScenes,
  sceneStartFrames,
  totalFrames,
} from "@/lib/timing";
// Từ clip-moves, KHÔNG từ clip.ts: clip.ts đọc đĩa bằng node:fs, và import nó
// vào một component "use client" làm webpack cố gói node:fs vào bundle trình
// duyệt — cả trang chết với UnhandledSchemeError.
import { CLIP_MOVES } from "@/lib/clip-moves";
import { VISUAL_STYLES } from "@/lib/styles";
import {
  JOB_STAGES,
  JOB_STAGE_LABEL,
  LAYOUTS,
  LAYOUT_HINT,
  LAYOUT_LABEL,
  LOOKS,
  LOOK_LABEL,
  MOTIONS,
  MOTION_HINT,
  MOTION_LABEL,
  SCENE_ROLE_LABEL,
  type Job,
  type Scene,
  type Storyboard,
  type Subject,
} from "@/lib/types";

const GATE_BLURB: Record<(typeof JOB_STAGES)[number], string> = {
  "kich-ban":
    "Sửa lời đọc cho từng cảnh. Thời lượng cảnh tự chạy theo số chữ — nên khi có giọng đọc thật, hình đã khớp sẵn, không phải dựng lại.",
  storyboard:
    "Chốt chữ trên màn hình và chuyển động camera của từng cảnh. Chữ lớn không phải phụ đề — đừng chép lại lời đọc.",
  "hinh-anh":
    "Gán ảnh vào từng cảnh. Ảnh thật của xưởng, của trường, của sản phẩm luôn thắng ảnh AI vẽ.",
  "xuat-ban":
    "Bước duy nhất tốn thời gian và tài nguyên thật. Ba cổng trước chỉ tốn chữ — sửa bao nhiêu lần cũng được.",
};

export function Studio({
  initialJob,
  subject: initialSubject,
  recipeName,
  pace,
  ttsEngine,
  spendPanel,
}: {
  initialJob: Job;
  subject: Subject;

  recipeName: string;
  pace: number;
  /** Bảng chi phí — dựng ở máy chủ để đọc được hoá đơn thật, truyền xuống làm slot. */
  spendPanel?: React.ReactNode;
  /** Định danh nhà cung cấp + mô hình đọc. Vào dấu vân giọng. */
  ttsEngine: string;
}) {
  const [job, setJob] = useState<Job>(initialJob);
  /**
   * Hồ sơ giữ ở state chứ không dùng thẳng prop.
   *
   * Tải ảnh vào một cảnh làm KHO ẢNH đổi, không chỉ bản dựng. Prop đến từ
   * component máy chủ nên nó đứng im cho tới lần tải lại trang — ảnh vừa tải
   * lên sẽ không có trong ô xổ, và khung xem trước không tìm thấy mediaId vừa
   * gán nên cảnh đó hiện nền màu thương hiệu. Nhìn ra đúng như tải lên thất bại.
   */
  const [subject, setSubject] = useState<Subject>(initialSubject);
  const [stage, setStage] = useState(initialJob.stage);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [writing, setWriting] = useState(false);
  const playerRef = useRef<PlayerRef>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const storyboard = job.storyboard;

  const inputProps = useMemo(
    () => (storyboard ? { storyboard, subject } : null),
    [storyboard, subject],
  );

  const starts = useMemo(
    () => (storyboard ? sceneStartFrames(storyboard) : []),
    [storyboard],
  );

  /* ------------------------- lưu có trì hoãn ------------------------- */

  const persist = useCallback(async (next: Job) => {
    setSaving(true);
    const res = await fetch(`/api/jobs/${next.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(next),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Lưu thất bại.");
    }
  }, []);

  const update = useCallback(
    (next: Job, immediate = false) => {
      setJob(next);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (immediate) {
        void persist(next);
      } else {
        saveTimer.current = setTimeout(() => void persist(next), 700);
      }
    },
    [persist],
  );

  /**
   * Sửa một cảnh. Thời lượng được tính lại NGAY tại trình duyệt bằng đúng công
   * thức mà máy chủ dùng — nên khung xem trước bên trái nhảy đúng nhịp mới
   * ngay khi bạn gõ, không phải đợi lưu xong.
   */
  const patchScene = useCallback(
    (id: string, patch: Partial<Scene>) => {
      if (!storyboard) return;
      const scenes = retimeScenes(
        storyboard.scenes.map((s) => {
          if (s.id !== id) return s;
          const merged = { ...s, ...patch };
          // Sửa lời đọc thì file giọng cũ không còn đúng nữa — trả thời lượng
          // về chế độ suy từ số chữ để nhịp bám theo chữ mới ngay lập tức,
          // đợi sinh lại giọng thì mới đo lại.
          if (patch.narration !== undefined && patch.narration !== s.narration) {
            merged.durationSource = "estimated";
          }
          return merged;
        }),
        storyboard.fps,
        pace,
      );
      update({ ...job, storyboard: { ...storyboard, scenes } });
    },
    [job, storyboard, update, pace],
  );

  /* ----------------------------- kịch bản ----------------------------- */

  async function askClaude() {
    setWriting(true);
    setError("");
    setNotice("");
    const res = await fetch(`/api/jobs/${job.id}/script`, { method: "POST" });
    const data = await res.json();
    setWriting(false);

    if (!res.ok) {
      setError(data.error ?? "Không sinh được kịch bản.");
      return;
    }

    setJob(data.job);
    const over = (data.overBudget ?? []) as Array<{ index: number; over: number }>;
    setNotice(
      over.length > 0
        ? `${data.notes} — Lưu ý: cảnh ${over
            .map((o) => o.index + 1)
            .join(", ")} vẫn vượt ngân sách chữ, nên cắt bớt.`
        : data.notes,
    );
  }

  /* ---------------------------- giọng đọc ---------------------------- */

  const [voicing, setVoicing] = useState(false);

  async function makeVoice() {
    setVoicing(true);
    setError("");
    setNotice("");
    const res = await fetch(`/api/jobs/${job.id}/voice`, { method: "POST" });
    const data = await res.json();
    setVoicing(false);

    if (!res.ok) {
      setError(data.error ?? "Không sinh được giọng đọc.");
      return;
    }

    setJob(data.job);
    setNotice(
      `Đã sinh ${data.created} câu bằng giọng ${data.voice}` +
        (data.reused ? `, dùng lại ${data.reused} câu chưa đổi lời` : "") +
        `. Thời lượng video giờ là ${data.totalSeconds.toFixed(1)} giây, đo bằng file giọng thật.`,
    );
  }

  /* ----------------------------- clip AI ----------------------------- */

  async function makeClip(
    sceneId: string,
    tierId: string,
    prompt: string,
    moveId: string,
    styleId: string,
  ) {
    setError("");
    setNotice("");
    const res = await fetch(`/api/jobs/${job.id}/clip`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sceneId, tierId, prompt, moveId, styleId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Không sinh được clip.");
      return;
    }
    setNotice(`Đang sinh clip bằng ${data.tier}. Mất một đến ba phút.`);
    setJob((j) => ({
      ...j,
      storyboard: j.storyboard
        ? {
            ...j.storyboard,
            scenes: j.storyboard.scenes.map((s) =>
              s.id === sceneId
                ? {
                    ...s,
                    videoStatus: "running" as const,
                    videoTier: tierId,
                    videoMove: moveId,
                    videoStyle: styleId,
                  }
                : s,
            ),
          }
        : j.storyboard,
    }));
  }

  // Hỏi lại trạng thái khi có cảnh đang sinh clip.
  const anyClipRunning = storyboard?.scenes.some(
    (s) => s.videoStatus === "running",
  );
  useEffect(() => {
    if (!anyClipRunning) return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/jobs/${job.id}`);
      if (!res.ok) return;
      const fresh = (await res.json()) as Job;
      setJob((prev) => ({ ...prev, storyboard: fresh.storyboard }));
    }, 5000);
    return () => clearInterval(t);
  }, [anyClipRunning, job.id]);

  /* ------------------------------ render ------------------------------ */

  async function startRender() {
    setError("");
    const res = await fetch(`/api/jobs/${job.id}/render`, { method: "POST" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Không bắt đầu render được.");
      return;
    }
    setJob((j) => ({
      ...j,
      stage: "xuat-ban",
      render: { ...j.render, status: "running", progress: 0, message: "Đang xếp hàng…" },
    }));
  }

  // Hỏi lại tiến độ khi đang render.
  useEffect(() => {
    if (job.render.status !== "running") return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/jobs/${job.id}`);
      if (!res.ok) return;
      const fresh = (await res.json()) as Job;
      setJob((prev) => ({ ...prev, render: fresh.render }));
    }, 1500);
    return () => clearInterval(t);
  }, [job.render.status, job.id]);

  function approve(gate: "kich-ban" | "storyboard" | "hinh-anh") {
    const order = JOB_STAGES;
    const next = order[order.indexOf(gate) + 1] ?? "xuat-ban";
    const updated: Job = {
      ...job,
      approved: { ...job.approved, [gate]: true },
      stage: next,
    };
    update(updated, true);
    setStage(next);
  }

  const seekToScene = (index: number) =>
    playerRef.current?.seekTo(starts[index] ?? 0);

  /* ------------------------------- nhạc nền ------------------------------- */

  const [musicBusy, setMusicBusy] = useState(false);

  const uploadMusic = useCallback(
    async (file: File) => {
      setMusicBusy(true);
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/jobs/${job.id}/nhac`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      setMusicBusy(false);
      if (!res.ok) return setError(data.error ?? "Không tải được nhạc.");
      setJob(data.job);
      setNotice("Đã thêm nhạc nền.");
    },
    [job.id],
  );

  /**
   * Đưa video của người dùng vào một cảnh.
   *
   * Không đi qua fal, không tốn gì, và là đường duy nhất để đặt CẢNH QUAY THẬT
   * vào bản dựng. Với video giới thiệu một tổ chức có thật thì đây mới là
   * đường chính; sinh clip AI là phương án khi chưa có footage.
   */
  const uploadClip = useCallback(
    async (sceneId: string, file: File) => {
      setError("");
      const fd = new FormData();
      fd.append("file", file);
      fd.append("sceneId", sceneId);
      const res = await fetch(`/api/jobs/${job.id}/clip/tay`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error ?? "Không tải được video.");
      setJob(data.job);
      setNotice("Đã thay video cho cảnh.");
    },
    [job.id],
  );

  const uploadSceneImage = useCallback(
    async (sceneId: string, file: File) => {
      setError("");
      const fd = new FormData();
      fd.append("file", file);
      fd.append("sceneId", sceneId);
      const res = await fetch(`/api/jobs/${job.id}/anh-canh`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error ?? "Không tải được ảnh.");
      setJob(data.job);
      setSubject(data.subject);
      setNotice(
        `Đã gán ảnh ${data.asset.width}×${data.asset.height} vào cảnh.` +
          (data.asset.width < 2000
            ? " Ảnh dưới 2000px — camera phóng vào có thể bị rỗ."
            : ""),
      );
    },
    [job.id],
  );

  const removeClip = useCallback(
    async (sceneId: string) => {
      const res = await fetch(`/api/jobs/${job.id}/clip/tay`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sceneId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error ?? "Không gỡ được video.");
      setJob(data.job);
      setNotice("Đã gỡ video — cảnh quay lại dùng ảnh tĩnh.");
    },
    [job.id],
  );

  const removeMusic = useCallback(async () => {
    setMusicBusy(true);
    const res = await fetch(`/api/jobs/${job.id}/nhac`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setMusicBusy(false);
    if (!res.ok) return setError(data.error ?? "Không gỡ được nhạc.");
    setJob(data.job);
  }, [job.id]);

  const patchMusic = useCallback(
    (patch: Partial<NonNullable<typeof storyboard>["music"]>) => {
      if (!storyboard) return;
      update({
        ...job,
        storyboard: { ...storyboard, music: { ...storyboard.music, ...patch } },
      });
    },
    [job, storyboard, update],
  );

  /** Sửa thuộc tính của cả bản dựng: bộ màu, phụ đề. */
  const patchStoryboard = useCallback(
    (patch: Partial<Storyboard>) => {
      if (!storyboard) return;
      update({ ...job, storyboard: { ...storyboard, ...patch } });
    },
    [job, storyboard, update],
  );

  /* ------------------------- lịch sử hoàn tác ------------------------- */

  /**
   * Ngăn xếp hoàn tác chỉ giữ STORYBOARD, không giữ cả Job.
   *
   * Job còn chứa trạng thái render và sổ chi phí — hai thứ đến từ máy chủ và
   * KHÔNG được phép quay ngược. Hoàn tác một lần dựng mà xoá luôn dòng chi phí
   * của clip AI đã sinh thì sổ sai, còn tiền thì vẫn mất.
   */
  const [past, setPast] = useState<NonNullable<Job["storyboard"]>[]>([]);
  const [future, setFuture] = useState<NonNullable<Job["storyboard"]>[]>([]);

  const commit = useCallback(
    (
      next: NonNullable<Job["storyboard"]>,
      opts: { immediate?: boolean; mergeable?: boolean } = {},
    ) => {
      if (!storyboard) return;
      setPast((p) => {
        // Kéo mép sinh ra hàng chục bước liên tiếp; gộp chúng lại để một lần
        // ⌘Z quay về trước cả cú kéo, không phải bấm ba mươi lần.
        if (opts.mergeable && p.length && past.length === p.length) return p;
        return [...p.slice(-49), storyboard];
      });
      setFuture([]);
      update({ ...job, storyboard: next }, opts.immediate);
    },
    [job, storyboard, update, past.length],
  );

  const undo = useCallback(() => {
    if (!past.length || !storyboard) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [storyboard, ...f].slice(0, 50));
    update({ ...job, storyboard: prev }, true);
  }, [past, storyboard, job, update]);

  const redo = useCallback(() => {
    if (!future.length || !storyboard) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, storyboard]);
    update({ ...job, storyboard: next }, true);
  }, [future, storyboard, job, update]);

  /* --------------------------- thao tác cảnh --------------------------- */

  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);

  const newSceneId = () =>
    `sc_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  /**
   * Tách một cảnh tại đầu đọc.
   *
   * Lời đọc và file giọng ở lại nửa ĐẦU, nửa sau thành cảnh câm. Chia đôi file
   * giọng theo thời gian là chia giữa một từ — cách duy nhất đúng là viết lại
   * lời cho hai nửa rồi đọc lại, và giao diện để người dùng tự làm việc đó.
   */
  const splitScene = useCallback(
    (id: string, atFrameWithinScene: number) => {
      if (!storyboard) return;
      const i = storyboard.scenes.findIndex((s) => s.id === id);
      if (i < 0) return;
      const src = storyboard.scenes[i];
      const head = Math.round(atFrameWithinScene);
      const tail = src.durationInFrames - head;
      if (head < 2 || tail < 2) return;

      const a: Scene = {
        ...src,
        durationInFrames: head,
        durationSource: "locked",
      };
      const b: Scene = {
        ...src,
        id: newSceneId(),
        durationInFrames: tail,
        durationSource: "locked",
        narration: "",
        audioUrl: "",
        audioSeconds: 0,
        audioFor: "",
        // Clip AI thuộc về khung hình gốc, không nhân bản sang nửa sau — nếu
        // không thì hai cảnh liền nhau phát đúng một đoạn phim y hệt.
        videoUrl: "",
        videoStatus: "idle",
        videoMessage: "",
      };
      const scenes = [...storyboard.scenes];
      scenes.splice(i, 1, a, b);
      commit({ ...storyboard, scenes }, { immediate: true });
      setSelectedSceneId(b.id);
    },
    [storyboard, commit],
  );

  const duplicateScene = useCallback(
    (id: string) => {
      if (!storyboard) return;
      const i = storyboard.scenes.findIndex((s) => s.id === id);
      if (i < 0) return;
      const copy: Scene = {
        ...storyboard.scenes[i],
        id: newSceneId(),
        audioUrl: "",
        audioSeconds: 0,
        audioFor: "",
        videoUrl: "",
        videoStatus: "idle",
        videoMessage: "",
      };
      const scenes = [...storyboard.scenes];
      scenes.splice(i + 1, 0, copy);
      commit({ ...storyboard, scenes }, { immediate: true });
      setSelectedSceneId(copy.id);
    },
    [storyboard, commit],
  );

  const deleteScene = useCallback(
    (id: string) => {
      if (!storyboard || storyboard.scenes.length <= 1) return;
      const scenes = storyboard.scenes.filter((s) => s.id !== id);
      commit({ ...storyboard, scenes }, { immediate: true });
      setSelectedSceneId(null);
    },
    [storyboard, commit],
  );

  const insertSceneAfter = useCallback(
    (index: number) => {
      if (!storyboard) return;
      const blank: Scene = {
        ...storyboard.scenes[index],
        id: newSceneId(),
        narration: "",
        kicker: "",
        onScreenText: "",
        onScreenSubtext: "",
        mediaId: null,
        stat: null,
        partners: [],
        layout: "full-bleed",
        durationInFrames: Math.round(storyboard.fps * 2),
        durationSource: "locked",
        audioUrl: "",
        audioSeconds: 0,
        audioFor: "",
        videoUrl: "",
        videoStatus: "idle",
        videoMessage: "",
      };
      const scenes = [...storyboard.scenes];
      scenes.splice(index + 1, 0, blank);
      commit({ ...storyboard, scenes }, { immediate: true });
      setSelectedSceneId(blank.id);
    },
    [storyboard, commit],
  );

  /** Đổi thứ tự cảnh. */
  const reorderScene = useCallback(
    (from: number, to: number) => {
      if (!storyboard) return;
      const scenes = [...storyboard.scenes];
      const [moved] = scenes.splice(from, 1);
      scenes.splice(to, 0, moved);
      commit({ ...storyboard, scenes }, { immediate: true });
    },
    [storyboard, commit],
  );

  /**
   * Chỉnh thời lượng bằng tay.
   *
   * Khoá luôn nhịp của cảnh đó: đây là quyết định của người dựng, và bộ tính
   * nhịp không được phép tính đè lên nó ở lần sửa lời tiếp theo.
   */
  const resizeScene = useCallback(
    (id: string, durationInFrames: number) => {
      if (!storyboard) return;
      const scenes = storyboard.scenes.map((s) =>
        s.id === id
          ? { ...s, durationInFrames, durationSource: "locked" as const }
          : s,
      );
      commit({ ...storyboard, scenes }, { mergeable: true });
    },
    [storyboard, commit],
  );

  if (!storyboard || !inputProps) {
    return <p className="text-sm">Bản dựng này chưa có storyboard.</p>;
  }

  const frames = totalFrames(storyboard);
  const voice = subject.voiceName || "Kore";
  // Lời đã sửa sau khi sinh giọng thì dấu vân không còn khớp — so sánh ngay ở
  // trình duyệt để cảnh báo hiện lúc bạn vừa gõ xong, không đợi lưu.
  const narrationLines = storyboard.scenes.map((s) => s.narration.trim());
  const staleVoiceCount = storyboard.scenes.filter(
    (s, i) =>
      s.narration.trim() !== "" &&
      s.audioUrl !== "" &&
      s.audioFor !==
        narrationFingerprint(
          narrationContextKey(narrationLines, i, ttsEngine),
          voice,
          ttsEngine,
        ),
  ).length;
  const scenesWithoutMedia = storyboard.scenes.filter(
    (s) => !s.mediaId && s.layout !== "outro" && s.layout !== "logo-wall",
  ).length;

  return (
    <div>
      {/* ------------------------------ đầu trang ------------------------------ */}
      <div className="mb-5 flex items-start justify-between gap-6">
        <div>
          <Link
            href="/"
            className="text-xs text-[var(--color-muted)] hover:text-white"
          >
            ← Bản dựng
          </Link>
          <h1 className="mt-1.5 text-xl font-extrabold tracking-tight">
            {job.title}
          </h1>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            {recipeName} · {storyboard.scenes.length} cảnh ·{" "}
            {formatSeconds(frames, storyboard.fps)} · {storyboard.width}×
            {storyboard.height}
            {saving ? " · đang lưu…" : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={`/ho-so/${subject.id}`}
            className="rounded-lg border border-[var(--color-line)] bg-[var(--color-panel-2)] px-4 py-2.5 text-sm font-semibold transition hover:border-[var(--color-brand)]"
          >
            Sửa hồ sơ
          </Link>
          {/* Render luôn bấm được từ mọi cổng — bốn cổng là chỗ SỬA, không
              phải hàng rào phải vượt qua theo thứ tự. */}
          <Button
            variant="accent"
            onClick={() => {
              setStage("xuat-ban");
              void startRender();
            }}
            disabled={job.render.status === "running"}
          >
            {job.render.status === "running"
              ? `Đang render ${Math.round(job.render.progress * 100)}%`
              : job.render.status === "done"
                ? "Render lại"
                : "Render ra MP4"}
          </Button>
        </div>
      </div>

      {/* ------------------------------- 4 cổng ------------------------------- */}
      <div className="mb-5 flex flex-wrap gap-2">
        {JOB_STAGES.map((g, i) => {
          const done = g !== "xuat-ban" && job.approved[g];
          const active = stage === g;
          return (
            <button
              key={g}
              onClick={() => setStage(g)}
              className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                active
                  ? "border-[var(--color-brand)] bg-[var(--color-panel-2)] text-white"
                  : "border-[var(--color-line)] text-[var(--color-muted)] hover:text-white"
              }`}
            >
              <span
                className={`grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold ${
                  done
                    ? "bg-emerald-500 text-black"
                    : "bg-[var(--color-line)] text-[var(--color-muted)]"
                }`}
              >
                {done ? "✓" : i + 1}
              </span>
              {JOB_STAGE_LABEL[g]}
            </button>
          );
        })}
      </div>

          {/* ------------------------------------------------------------------ *
           * Ba hàng xếp dọc, không phải ba cột cạnh nhau.
           *
           * Bản trước nhồi trình dựng và hai bảng "cả video" vào cùng một hàng,
           * nên trình dựng chỉ còn khoảng một nửa bề ngang — với video 70 giây
           * thì chỉ nhìn thấy tới giây thứ 25 và phải cuộn ngang để thấy phần
           * còn lại. Trình dựng là thứ duy nhất trong trang có chiều dài tỉ lệ
           * THUẬN với độ dài video, nên nó là thứ duy nhất phải chiếm hết bề
           * ngang; mọi bảng khác cao bao nhiêu cũng được.
           *
           *   Hàng 1 — cả video: xem trước, bộ màu, nhạc, chi phí
           *   Hàng 2 — trình dựng, hết bề ngang
           *   Hàng 3 — từng cảnh
           *
           * Khung xem trước là 9:16, nên ở bề ngang 300px nó đã cao 533px trong
           * khi mấy bảng điều khiển chỉ cao chừng 200px. Xếp cạnh nhau kiểu
           * thẳng tuột là thừa ra một khoảng chết gần 400px bên phải. Vì vậy MỌI
           * thứ thuộc "cả video" đều dồn sang cột phải — kể cả ô hướng dẫn cổng
           * và bảng chi phí, hai thứ vốn nằm chỗ khác — cho hai cột cao xấp xỉ
           * nhau. Đây là lý do bảng chi phí không nằm dưới khung xem trước nữa.
           * ------------------------------------------------------------------ */}
          <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
            <Card className="overflow-hidden self-start p-3">
              <div className="overflow-hidden rounded-xl bg-black">
                <Player
                  ref={playerRef}
                  component={ShortVideo}
                  inputProps={inputProps}
                  durationInFrames={frames}
                  fps={storyboard.fps}
                  compositionWidth={storyboard.width}
                  compositionHeight={storyboard.height}
                  style={{ width: "100%" }}
                  controls
                  loop
                  acknowledgeRemotionLicense
                />
              </div>
              <p className="px-1 pb-1 pt-3 text-[11px] leading-relaxed text-[var(--color-muted)]">
                Đây là video thật, không phải bản mô phỏng. Kéo tua thoải mái —
                chưa render nên chưa tốn gì.
              </p>
            </Card>

            <div className="flex flex-col gap-5">
              <Card className="p-5">
                <p className="text-[13px] leading-relaxed text-[var(--color-muted)]">
                  {GATE_BLURB[stage]}
                </p>
              </Card>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {/* --------------------- bộ màu phim + phụ đề --------------------- */}
            <Card className="p-5">
              <h3 className="mb-2 text-sm font-bold">Bộ màu phim</h3>
              <select
                value={storyboard.look}
                onChange={(e) =>
                  patchStoryboard({ look: e.target.value as Storyboard["look"] })
                }
              >
                {LOOKS.map((l) => (
                  <option key={l} value={l}>
                    {LOOK_LABEL[l]}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--color-muted)]">
                Áp cho CẢ video, không phải từng cảnh. Đây là thứ khiến những tấm
                ảnh chụp ở bốn thời điểm khác nhau trông như cùng một bộ phim —
                nên nó phải giống nhau ở mọi cảnh mới có tác dụng.
              </p>

              <label className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-[var(--color-muted)]">
                <input
                  type="checkbox"
                  checked={storyboard.subtitles}
                  onChange={(e) =>
                    patchStoryboard({ subtitles: e.target.checked })
                  }
                  className="mt-0.5"
                />
                <span>
                  Phụ đề chạy theo lời đọc.{" "}
                  <span className="text-[var(--color-muted)]">
                    Phần lớn người xem short-form xem tắt tiếng — tắt phụ đề là
                    mất nội dung với họ. Cảnh nào có chữ lớn trùng lời đọc thì hệ
                    thống tự bỏ phụ đề, không cần tắt tay.
                  </span>
                </span>
              </label>

              <label className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-[var(--color-muted)]">
                <input
                  type="checkbox"
                  checked={storyboard.grain ?? true}
                  onChange={(e) => patchStoryboard({ grain: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  Hạt phim.{" "}
                  <span className="text-[var(--color-muted)]">
                    Trên ảnh chụp thật nó hoà vào nhiễu cảm biến và cho ra kết
                    cấu. Trên nền phẳng và hình vector thì không có gì để hoà,
                    và vì lát hạt trượt ở mọi khung hình nên mắt đọc ra là chớp
                    nháy. Bản dựng thiên về đồ hoạ và chữ thì nên tắt. Tối góc
                    và chỉnh màu vẫn giữ nguyên.
                  </span>
                </span>
              </label>
            </Card>

            {/* ------------------------------ nhạc nền ------------------------------ */}
            <Card className="p-5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-bold">Nhạc nền</h3>
                {storyboard.music.url ? (
                  <button
                    onClick={removeMusic}
                    disabled={musicBusy}
                    className="text-[11px] text-red-400 hover:underline disabled:opacity-50"
                  >
                    Gỡ
                  </button>
                ) : null}
              </div>

              {storyboard.music.url ? (
                <div className="space-y-2.5">
                  <audio
                    src={storyboard.music.url}
                    controls
                    className="h-8 w-full"
                  />
                  <label className="flex items-center gap-3 text-[11px] text-[var(--color-muted)]">
                    <span className="w-20 shrink-0">Âm lượng</span>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={Math.round(storyboard.music.gain * 100)}
                      onChange={(e) =>
                        patchMusic({ gain: Number(e.target.value) / 100 })
                      }
                      className="flex-1"
                    />
                    <span className="w-8 shrink-0 text-right tabular-nums text-white">
                      {Math.round(storyboard.music.gain * 100)}
                    </span>
                  </label>
                  <label className="flex items-start gap-2 text-[11px] leading-relaxed text-[var(--color-muted)]">
                    <input
                      type="checkbox"
                      checked={storyboard.music.duck}
                      onChange={(e) => patchMusic({ duck: e.target.checked })}
                      className="mt-0.5"
                    />
                    <span>
                      Tự hạ nhạc khi có lời đọc.{" "}
                      <span className="text-[var(--color-muted)]">
                        Nhạc để nguyên một mức từ đầu tới cuối là lỗi phổ biến
                        nhất của video tự dựng — lời phải chen qua nó.
                      </span>
                    </span>
                  </label>
                </div>
              ) : (
                <label className="block cursor-pointer rounded-lg border border-dashed border-[var(--color-line)] px-3 py-3 text-center text-[11px] text-[var(--color-muted)] transition hover:border-[var(--color-brand)]">
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp4,audio/aac,audio/ogg"
                    className="hidden"
                    disabled={musicBusy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void uploadMusic(f);
                      e.target.value = "";
                    }}
                  />
                  {musicBusy ? "Đang tải…" : "Chọn file nhạc — MP3, M4A, AAC, OGG"}
                  <span className="mt-1 block text-[10px]">
                    Dùng thư viện có bản quyền. Không dùng nhạc AI cho video
                    thương mại.
                  </span>
                </label>
              )}
            </Card>
              </div>

              {spendPanel ?? null}
            </div>
          </div>

      {/* --------------- trình dựng — chiếm hết bề ngang trang --------------- */}
      <Card className="mb-5 p-4">
        <Timeline
          scenes={storyboard.scenes}
          fps={storyboard.fps}
          music={storyboard.music}
          playerRef={playerRef}
          selectedId={selectedSceneId}
          onSelect={setSelectedSceneId}
          onReorder={reorderScene}
          onResize={resizeScene}
          onSplit={splitScene}
          onDuplicate={duplicateScene}
          onDelete={deleteScene}
          onInsertAfter={insertSceneAfter}
          onUndo={undo}
          onRedo={redo}
          canUndo={past.length > 0}
          canRedo={future.length > 0}
        />
      </Card>

      {/* --------------------- từng cảnh — hết bề ngang --------------------- */}
      <div>
          {error ? (
            <p className="mb-4 rounded-lg border border-red-900/50 bg-red-950/30 px-3.5 py-3 text-sm leading-relaxed text-red-300">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className="mb-4 rounded-lg border border-blue-900/50 bg-blue-950/30 px-3.5 py-3 text-sm leading-relaxed text-blue-200">
              {notice}
            </p>
          ) : null}

          {stage === "xuat-ban" ? (
            <RenderPanel job={job} onRender={startRender} />
          ) : (
            <>
              {stage === "kich-ban" ? (
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <Button
                    variant="primary"
                    onClick={askClaude}
                    disabled={writing || voicing}
                  >
                    {writing ? "Claude đang viết…" : "Nhờ Claude viết lại lời"}
                  </Button>
                  <Button onClick={makeVoice} disabled={voicing || writing}>
                    {voicing
                      ? "Đang đọc…"
                      : `Sinh giọng đọc (${subject.voiceName || "Kore"})`}
                  </Button>
                  <span className="text-xs text-[var(--color-muted)]">
                    {job.scriptSource === "claude"
                      ? "Lời hiện tại do Claude viết"
                      : "Lời hiện tại là bản nháp từ công thức"}
                  </span>
                </div>
              ) : null}

              {stage === "kich-ban" && staleVoiceCount > 0 ? (
                <p className="mb-4 rounded-lg border border-amber-900/50 bg-amber-950/30 px-3.5 py-3 text-xs leading-relaxed text-amber-300">
                  {staleVoiceCount} cảnh có lời đã sửa sau khi sinh giọng — file
                  giọng đang cũ hơn chữ. Bấm “Sinh giọng đọc” để đọc lại; những
                  câu chưa đổi sẽ được dùng lại, không gọi API thừa.
                </p>
              ) : null}

              {stage === "hinh-anh" && scenesWithoutMedia > 0 ? (
                <p className="mb-4 rounded-lg border border-amber-900/50 bg-amber-950/30 px-3.5 py-3 text-xs leading-relaxed text-amber-300">
                  Còn {scenesWithoutMedia} cảnh chưa có ảnh — những cảnh đó sẽ
                  dùng nền màu thương hiệu.{" "}
                  <Link
                    href={`/ho-so/${subject.id}`}
                    className="underline underline-offset-2"
                  >
                    Thêm ảnh vào hồ sơ
                  </Link>
                  .
                </p>
              ) : null}

              <div className="space-y-3">
                {storyboard.scenes.map((scene, i) => (
                  <SceneRow
                    key={scene.id}
                    index={i}
                    scene={scene}
                    stage={stage}
                    subject={subject}
                    voice={voice}
                    ttsEngine={ttsEngine}
                    fps={storyboard.fps}
                    onSeek={() => seekToScene(i)}
                    onChange={(patch) => patchScene(scene.id, patch)}
                    onClip={(tierId, prompt, moveId, styleId) =>
                      makeClip(scene.id, tierId, prompt, moveId, styleId)
                    }
                    onUploadImage={(file) => uploadSceneImage(scene.id, file)}
                    onUploadClip={(file) => uploadClip(scene.id, file)}
                    onRemoveClip={() => removeClip(scene.id)}
                  />
                ))}
              </div>

              <div className="mt-5 flex justify-end">
                <Button
                  variant="accent"
                  onClick={() =>
                    approve(stage as "kich-ban" | "storyboard" | "hinh-anh")
                  }
                >
                  Duyệt {JOB_STAGE_LABEL[stage].toLowerCase()} →
                </Button>
              </div>
            </>
          )}
      </div>
    </div>
  );
}

/* ------------------------------- một cảnh ------------------------------- */

function SceneRow({
  index,
  scene,
  stage,
  subject,
  voice,
  ttsEngine,
  fps,
  onSeek,
  onChange,
  onClip,
  onUploadImage,
  onUploadClip,
  onRemoveClip,
}: {
  index: number;
  scene: Scene;
  stage: Job["stage"];
  subject: Subject;
  voice: string;
  ttsEngine: string;
  fps: number;
  onSeek: () => void;
  onChange: (patch: Partial<Scene>) => void;
  onClip: (
    tierId: string,
    prompt: string,
    moveId: string,
    styleId: string,
  ) => void;
  onUploadImage: (file: File) => void;
  onUploadClip: (file: File) => void;
  onRemoveClip: () => void;
}) {
  const syllables = countSyllables(scene.narration);
  const measured = scene.durationSource === "measured";
  // Khi đã có giọng thật thì thời lượng là sự thật đo được, không phải ước
  // lượng — cảnh báo ngân sách chữ không còn ý nghĩa.
  const warning = measured ? null : narrationWarning(scene, fps);
  const staleVoice =
    scene.audioUrl !== "" &&
    scene.narration.trim() !== "" &&
    scene.audioFor !== narrationFingerprint(scene.narration, voice, ttsEngine);
  const asset = subject.media.find((m) => m.id === scene.mediaId);

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-[var(--color-panel-2)] text-xs font-bold">
            {index + 1}
          </span>
          <Badge>{SCENE_ROLE_LABEL[scene.role]}</Badge>
          <span className="text-xs text-[var(--color-muted)]">
            {(scene.durationInFrames / fps).toFixed(1)}s
            {syllables > 0 ? ` · ${syllables} chữ` : " · cảnh câm"}
          </span>
          {measured ? (
            <Badge tone="good">đo bằng giọng thật</Badge>
          ) : syllables > 0 ? (
            <Badge>ước lượng theo chữ</Badge>
          ) : null}
        </div>
        <button
          onClick={onSeek}
          className="text-xs font-semibold text-[var(--color-brand)] hover:underline"
        >
          Xem cảnh này
        </button>
      </div>

      {stage === "kich-ban" ? (
        <>
          <label>Lời đọc</label>
          <textarea
            rows={2}
            value={scene.narration}
            onChange={(e) => onChange({ narration: e.target.value })}
            placeholder="Để trống nếu đây là cảnh câm — chỉ có chữ và tiếng động."
          />
          {warning ? (
            <p className="mt-1.5 text-xs text-amber-400">{warning}</p>
          ) : null}
          {scene.audioUrl ? (
            <div className="mt-2.5">
              <audio
                src={scene.audioUrl}
                controls
                className="h-8 w-full max-w-sm"
              />
              {staleVoice ? (
                <p className="mt-1 text-xs text-amber-400">
                  Giọng này đọc theo lời cũ — sinh lại để khớp.
                </p>
              ) : (
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  {scene.audioSeconds.toFixed(1)}s giọng đọc
                </p>
              )}
            </div>
          ) : null}
        </>
      ) : null}

      {stage === "storyboard" ? (
        <div className="space-y-3">
          <div>
            <label>Chữ lớn trên màn hình</label>
            <input
              value={scene.onScreenText}
              onChange={(e) => onChange({ onScreenText: e.target.value })}
              placeholder="Tối đa 6 tiếng"
            />
          </div>
          <div>
            <label>Dòng phụ</label>
            <input
              value={scene.onScreenSubtext}
              onChange={(e) => onChange({ onScreenSubtext: e.target.value })}
              placeholder="Để trống được"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label>Chuyển động camera</label>
              <select
                value={scene.motion}
                onChange={(e) =>
                  onChange({ motion: e.target.value as Scene["motion"] })
                }
              >
                {MOTIONS.map((m) => (
                  <option key={m} value={m}>
                    {MOTION_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Bố cục</label>
              <select
                value={scene.layout}
                onChange={(e) =>
                  onChange({ layout: e.target.value as Scene["layout"] })
                }
              >
                {LAYOUTS.map((l) => (
                  <option key={l} value={l}>
                    {LAYOUT_LABEL[l]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-[var(--color-muted)]">
            {MOTION_HINT[scene.motion]}
          </p>
          <p className="text-xs leading-relaxed text-[var(--color-muted)]">
            <span className="font-semibold text-white">
              {LAYOUT_LABEL[scene.layout]}:
            </span>{" "}
            {LAYOUT_HINT[scene.layout]}
          </p>
          {/*
            Hai bố cục vẽ nền đồ hoạ bất kể cảnh có ảnh gì. Trước bản này người
            dựng không có cách nào biết, nên họ gán ảnh, thấy ảnh không lên, và
            tưởng hệ thống hỏng. Tệ hơn là sinh clip AI cho một cảnh như thế —
            mất tiền thật để lấy về một file không bao giờ được phát.
          */}
          {(scene.layout === "logo-wall" || scene.layout === "outro") &&
          (scene.mediaId || scene.videoUrl) ? (
            <p className="rounded-lg border border-amber-900/50 bg-amber-950/25 px-3 py-2 text-xs leading-relaxed text-amber-300">
              Bố cục “{LAYOUT_LABEL[scene.layout]}” luôn dùng nền đồ hoạ, nên{" "}
              {scene.videoUrl ? "clip AI" : "ảnh"} đã gán cho cảnh này sẽ không
              lên hình. Đổi sang “Hình tràn khung” nếu muốn thấy nó.
            </p>
          ) : null}
          {scene.layout === "stat" && !scene.stat ? (
            <p className="rounded-lg border border-amber-900/50 bg-amber-950/25 px-3 py-2 text-xs leading-relaxed text-amber-300">
              Bố cục “Con số lớn” chưa có số liệu nên cảnh này sẽ tự rơi về hình
              tràn khung. Số liệu phải do trường cung cấp — hệ thống không bịa.
            </p>
          ) : null}
          {scene.narration ? (
            <p className="text-xs italic leading-relaxed text-[var(--color-muted)]">
              Lời đọc: “{scene.narration}”
            </p>
          ) : null}
        </div>
      ) : null}

      {stage === "hinh-anh" ? (
        <div className="flex gap-3">
          {asset ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={asset.url}
              alt=""
              className="h-24 w-20 shrink-0 rounded-lg border border-[var(--color-line)] object-cover"
            />
          ) : (
            <div className="grid h-24 w-20 shrink-0 place-items-center rounded-lg border border-dashed border-[var(--color-line)] text-[10px] text-[var(--color-muted)]">
              chưa có
            </div>
          )}
          <div className="min-w-0 flex-1">
            <label>Ảnh cho cảnh này</label>
            <select
              value={scene.mediaId ?? ""}
              onChange={(e) =>
                onChange({ mediaId: e.target.value || null })
              }
            >
              <option value="">— Không dùng ảnh (nền màu thương hiệu) —</option>
              {subject.media.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.caption || m.id} · {m.width}×{m.height}
                </option>
              ))}
            </select>
            {asset && asset.width < 2000 ? (
              <p className="mt-1.5 text-xs text-amber-400">
                Ảnh chỉ rộng {asset.width}px — camera phóng vào sẽ bị rỗ. Đổi
                chuyển động sang “Đứng yên” hoặc thay ảnh lớn hơn.
              </p>
            ) : null}

            {/* Tải ảnh THẲNG vào cảnh — không phải sang trang hồ sơ rồi quay
                lại tìm trong ô xổ. Ảnh vào kho và gán vào cảnh trong một thao
                tác, kích thước đọc từ header file. */}
            {/*
              Viền và nền, KHÔNG phải một dòng chữ màu.

              Bản trước để nó là chữ đơn thuần, và người dùng đọc lướt qua đúng
              cái mình đang tìm rồi hỏi "chỗ nào cho tải ảnh lên?". Một dòng chữ
              nằm giữa một ô xổ và một dòng cảnh báo thì mắt xếp nó vào nhóm chú
              thích, không xếp vào nhóm bấm được — dù màu có khác đi.
            */}
            <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[var(--color-line)] px-3 py-2 text-xs font-semibold text-[var(--color-brand)] transition hover:border-[var(--color-brand)] hover:bg-[var(--color-panel-2)]">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadImage(f);
                  e.target.value = "";
                }}
              />
              <span aria-hidden className="text-sm leading-none">
                ↑
              </span>
              {asset ? "Thay bằng ảnh của bạn" : "Tải ảnh của bạn lên"}
            </label>
          </div>
        </div>
      ) : null}

      {stage === "hinh-anh" ? (
        <ClipPanel
          scene={scene}
          hasAsset={Boolean(asset)}
          assetTag={asset?.tag ?? ""}
          onClip={onClip}
          onUploadClip={onUploadClip}
          onRemoveClip={onRemoveClip}
        />
      ) : null}
    </Card>
  );
}

/* --------------------------- clip AI cho cảnh --------------------------- */

const TIER_UI = [
  { id: "long", label: "Seedance v1 Pro", cost: "×1 — mặc định, rẻ nhất" },
  { id: "cinematic", label: "Kling Pro 2.1", cost: "×3 — nâng cấp khi cần" },
  { id: "premium", label: "Kling Master 2.1", cost: "×8 — chỉ cảnh chủ lực" },
];

function ClipPanel({
  scene,
  hasAsset,
  assetTag,
  onClip,
  onUploadClip,
  onRemoveClip,
}: {
  scene: Scene;
  hasAsset: boolean;
  /** Nhãn của ảnh nguồn — dùng để đoán ảnh có người hay không. */
  assetTag: string;
  onClip: (
    tierId: string,
    prompt: string,
    moveId: string,
    styleId: string,
  ) => void;
  onUploadClip: (file: File) => void;
  onRemoveClip: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [tier, setTier] = useState(scene.videoTier || "long");
  const [prompt, setPrompt] = useState(scene.videoPrompt);
  const [move, setMove] = useState(scene.videoMove || "theo-canh");
  const [style, setStyle] = useState(scene.videoStyle || "tai-lieu");

  const chosenMove = CLIP_MOVES.find((m) => m.id === move) ?? CLIP_MOVES[0];
  const chosenStyle =
    VISUAL_STYLES.find((s) => s.id === style) ?? VISUAL_STYLES[0];
  // Chỉ đoán, không chặn: nhãn ảnh là thứ người dùng tự đặt nên không phải sự
  // thật, và một ảnh nhãn "toan-canh" vẫn có thể có người đứng trong đó.
  const looksLikePerson = assetTag === "nguoi" || assetTag === "nhan-vat";

  if (scene.videoStatus === "running") {
    return (
      <div className="mt-3 rounded-lg border border-blue-900/50 bg-blue-950/25 px-3.5 py-2.5 text-xs text-blue-200">
        {scene.videoMessage || "Đang sinh clip…"} Mất một đến ba phút.
      </div>
    );
  }

  return (
    <div className="mt-3">
      {scene.videoUrl ? (
        <div className="mb-2 flex items-start gap-3">
          <video
            src={scene.videoUrl}
            muted
            loop
            autoPlay
            playsInline
            className="h-28 w-20 shrink-0 rounded-lg border border-emerald-800 object-cover"
          />
          <div className="min-w-0">
            <Badge tone="good">
              {scene.videoUrl.includes("-tay.")
                ? "Video tự đưa vào — cảnh quay thật"
                : "Đã có clip AI — chuyển động thật"}
            </Badge>
            <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)]">
              {scene.videoMessage}
            </p>
            <button
              onClick={onRemoveClip}
              className="mt-1.5 text-xs font-semibold text-red-400 hover:underline"
            >
              Gỡ video khỏi cảnh
            </button>
          </div>
        </div>
      ) : null}

      {/* ------------------- video của người dùng ------------------- *
        *
        * Đặt TRƯỚC nút sinh clip AI, và cố ý như vậy. Cảnh quay thật không tốn
        * gì, không cần dán nhãn, và không bao giờ bị đọc thành bịa — nó là
        * đường chính, còn sinh clip AI là phương án khi chưa có footage. Bản
        * trước xếp ngược lại nên người dựng không biết là mình được phép đưa
        * video vào, và mặc định đi thẳng tới nấc tốn tiền.
        */}
      <label className="mb-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[var(--color-line)] px-3 py-2 text-xs font-semibold text-[var(--color-brand)] transition hover:border-[var(--color-brand)] hover:bg-[var(--color-panel-2)]">
        <input
          type="file"
          accept="video/mp4,video/quicktime,video/webm"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadClip(f);
            e.target.value = "";
          }}
        />
        <span aria-hidden className="text-sm leading-none">
          ↑
        </span>
        {scene.videoUrl ? "Thay bằng video khác" : "Tải video của bạn lên"}
      </label>

      {scene.videoStatus === "error" ? (
        <p className="mb-2 rounded-lg border border-red-900/50 bg-red-950/30 px-3 py-2 text-xs leading-relaxed text-red-300">
          {scene.videoMessage}
        </p>
      ) : null}

      {!open ? (
        <button
          onClick={() => setOpen(true)}
          disabled={!hasAsset}
          className="text-xs font-semibold text-[var(--color-brand)] hover:underline disabled:text-[var(--color-muted)] disabled:no-underline"
        >
          {hasAsset
            ? scene.videoUrl
              ? "Sinh lại clip AI…"
              : "Sinh clip AI cho cảnh này…"
            : "Cần gán ảnh trước khi sinh clip AI"}
        </button>
      ) : (
        <div className="rounded-xl border border-[var(--color-line)] p-3.5">
          <p className="mb-3 rounded-lg border border-amber-900/50 bg-amber-950/25 px-3 py-2 text-xs leading-relaxed text-amber-300">
            Bước này tốn tiền thật cho từng cảnh. Cố ý không có nút “sinh tất
            cả” — một video mười hai cảnh bấm nhầm một cái là mất tiền mười hai
            lần.
          </p>

          <label>Bậc engine</label>
          <select
            value={tier}
            onChange={(e) => setTier(e.target.value)}
            className="mb-3"
          >
            {TIER_UI.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} — {t.cost}
              </option>
            ))}
          </select>

          <label>Máy quay làm gì</label>
          <select value={move} onChange={(e) => setMove(e.target.value)}>
            {CLIP_MOVES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
                {m.needsPerson ? " — cần có người trong ảnh" : ""}
              </option>
            ))}
          </select>
          <p className="mt-1.5 mb-3 text-xs leading-relaxed text-[var(--color-muted)]">
            {chosenMove.hint}
          </p>

          {/*
            Đây là nấc duy nhất làm được cảnh người đi lại, nên cũng là chỗ duy
            nhất cần cảnh báo về ảnh nguồn: lệnh "đi theo người" trên một tấm ảnh
            không có người thì model phải bịa ra một người, và người bịa ra đổi
            hình dạng theo từng khung.
          */}
          {chosenMove.needsPerson && !looksLikePerson ? (
            <p className="mb-3 rounded-lg border border-amber-900/50 bg-amber-950/25 px-3 py-2 text-xs leading-relaxed text-amber-300">
              Ảnh nguồn của cảnh này không có nhãn “Con người”. Lệnh máy quay đi
              theo người cần ảnh thấy được cả người, tốt nhất là từ đầu tới chân —
              không có thì model tự bịa ra một người và người đó đổi hình dạng
              theo từng khung.
            </p>
          ) : null}

          <label>Phong cách hình</label>
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            {VISUAL_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <p className="mt-1.5 mb-3 text-xs leading-relaxed text-[var(--color-muted)]">
            {chosenStyle.note}
          </p>

          <label>Mô tả cảnh quay gửi cho model</label>
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Để trống thì hệ thống tự dựng theo hai ô trên, dùng công thức Jimeng 6 bước."
          />
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
            Sửa ô này là ghi đè hai ô trên. Chỉ một lệnh chuyển động camera mỗi
            cảnh — nhiều lệnh làm hình giật và loạn. Một dòng tả ánh sáng ăn đứt
            mười tính từ.
          </p>

          <div className="mt-3 flex gap-2">
            <Button
              variant="accent"
              size="sm"
              onClick={() => {
                onClip(tier, prompt, move, style);
                setOpen(false);
              }}
            >
              Sinh clip
            </Button>
            <Button size="sm" onClick={() => setOpen(false)}>
              Huỷ
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------ cổng render ------------------------------ */

function RenderPanel({ job, onRender }: { job: Job; onRender: () => void }) {
  const r = job.render;
  return (
    <Card className="p-6">
      {r.status === "running" ? (
        <>
          <p className="mb-3 text-sm font-semibold">{r.message}</p>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--color-panel-2)]">
            <div
              className="h-full rounded-full bg-[var(--color-accent)] transition-all"
              style={{ width: `${Math.max(r.progress * 100, 2)}%` }}
            />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[var(--color-muted)]">
            Lần render đầu tiên mất thêm khoảng một phút để đóng gói dự án. Các
            lần sau nhanh hơn nhiều.
          </p>
        </>
      ) : r.status === "done" ? (
        <>
          <div className="mb-4 flex items-center gap-2">
            <Badge tone="good">Hoàn tất</Badge>
            <span className="text-sm">Video đã sẵn sàng.</span>
          </div>
          <video
            src={r.outputUrl}
            controls
            className="mb-4 max-h-[520px] rounded-xl border border-[var(--color-line)]"
          />
          <div className="flex gap-2">
            <a
              href={r.outputUrl}
              download
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-black"
            >
              Tải MP4
            </a>
            <Button onClick={onRender}>Render lại</Button>
          </div>
        </>
      ) : (
        <>
          {r.status === "error" ? (
            <p className="mb-4 rounded-lg border border-red-900/50 bg-red-950/30 px-3.5 py-3 text-sm leading-relaxed text-red-300">
              {r.message}
            </p>
          ) : null}
          <p className="mb-4 text-[13px] leading-relaxed text-[var(--color-muted)]">
            Render chạy trên máy này. Một video 45 giây mất khoảng một đến ba
            phút tuỳ số ảnh.
          </p>
          <Button variant="accent" onClick={onRender}>
            Render ra MP4
          </Button>
        </>
      )}
    </Card>
  );
}
