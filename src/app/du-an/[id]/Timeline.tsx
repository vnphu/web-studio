"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PlayerRef } from "@remotion/player";
import { SCENE_ROLE_LABEL, type Music, type Scene } from "@/lib/types";

/**
 * Trình dựng theo thời gian.
 *
 * Danh sách cảnh ở cột phải là chỗ SỬA NỘI DUNG; chỗ này là chỗ SỬA NHỊP. Hai
 * việc khác nhau nên cần hai hình dạng khác nhau: đọc lời thì đọc theo chiều
 * dọc, còn cảm nhận nhịp thì phải thấy các cảnh dài ngắn CẠNH NHAU theo tỉ lệ
 * thật, và thấy tiếng chạy SONG SONG với hình.
 *
 * Ba làn chồng lên nhau vì đó là ba dòng thời gian độc lập:
 *
 *   HÌNH  — ảnh, clip AI, hoặc nền đồ hoạ; cắt theo cảnh
 *   LỜI   — file giọng, bắt đầu trễ 0,3 giây so với mép cảnh
 *   NHẠC  — một file chạy xuyên qua mọi nhát cắt
 *
 * Nhồi cả ba vào một hàng thì không nhìn ra được thứ quan trọng nhất: chỗ lời
 * tràn khỏi cảnh chứa nó.
 */

/** Khoảng lặng đầu cảnh trước khi giọng vào — khớp với bộ tính nhịp. */
const LEAD_IN = 0.3;
/** Cảnh không được ngắn hơn ngần này, kéo kiểu gì cũng vậy. */
const MIN_SECONDS = 0.6;
const LANE_H = 62;
const VOICE_H = 26;
const MUSIC_H = 22;
const RULER_H = 22;

export type TimelineOps = {
  onReorder: (from: number, to: number) => void;
  onResize: (id: string, durationInFrames: number) => void;
  onSplit: (id: string, atFrameWithinScene: number) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onInsertAfter: (index: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

type Props = TimelineOps & {
  scenes: Scene[];
  fps: number;
  music: Music;
  playerRef: React.RefObject<PlayerRef | null>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
};

function timecode(frames: number, fps: number): string {
  const total = Math.max(0, frames) / fps;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

export function Timeline({
  scenes,
  fps,
  music,
  playerRef,
  selectedId,
  onSelect,
  onReorder,
  onResize,
  onSplit,
  onDuplicate,
  onDelete,
  onInsertAfter,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: Props) {
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  /**
   * Điểm ảnh trên mỗi giây.
   *
   * Có phóng to thì mới dựng được video dài: ở mức vừa khít màn hình, một cảnh
   * một giây trong video ba phút chỉ rộng vài điểm ảnh — không bấm trúng, chưa
   * nói tới kéo mép.
   */
  const [pps, setPps] = useState(26);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const resizing = useRef<{ id: string; startX: number; startFrames: number } | null>(
    null,
  );
  const scrubbing = useRef(false);

  const totalFrames = scenes.reduce((n, s) => n + s.durationInFrames, 0) || 1;
  const totalSeconds = totalFrames / fps;
  const trackWidth = Math.max(totalSeconds * pps, 320);
  const xOf = (frame: number) => (frame / fps) * pps;

  const blocks = useMemo(() => {
    let cursor = 0;
    return scenes.map((scene, i) => {
      const from = cursor;
      cursor += scene.durationInFrames;
      return { scene, i, from, to: cursor };
    });
  }, [scenes]);

  const selected = blocks.find((b) => b.scene.id === selectedId) ?? null;

  /* ----------------------------- trình phát ----------------------------- */

  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    const onFrame = (e: { detail: { frame: number } }) =>
      setPlayhead(e.detail.frame);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    p.addEventListener("frameupdate", onFrame);
    p.addEventListener("play", onPlay);
    p.addEventListener("pause", onPause);
    return () => {
      p.removeEventListener("frameupdate", onFrame);
      p.removeEventListener("play", onPlay);
      p.removeEventListener("pause", onPause);
    };
  }, [playerRef, scenes.length]);

  const seek = useCallback(
    (frame: number) => {
      const f = Math.max(0, Math.min(Math.round(frame), totalFrames - 1));
      playerRef.current?.seekTo(f);
      setPlayhead(f);
    },
    [playerRef, totalFrames],
  );

  /** Nhát cắt gần nhất về trước / về sau — cách di chuyển tự nhiên khi dựng. */
  const jumpCut = useCallback(
    (dir: -1 | 1) => {
      const cuts = [0, ...blocks.map((b) => b.to)];
      const next =
        dir < 0
          ? [...cuts].reverse().find((c) => c < playhead - 1)
          : cuts.find((c) => c > playhead + 1);
      seek(next ?? (dir < 0 ? 0 : totalFrames - 1));
    },
    [blocks, playhead, seek, totalFrames],
  );

  /* ------------------------------ bàn phím ------------------------------ */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      // Đang gõ trong ô nhập thì phím tắt phải câm, nếu không mỗi lần gõ chữ
      // "s" là cắt cảnh.
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          el.isContentEditable)
      )
        return;

      const step = e.shiftKey ? fps : 1;
      if (e.code === "Space") {
        e.preventDefault();
        playerRef.current?.toggle();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        seek(playhead - step);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seek(playhead + step);
      } else if (e.key === "s" || e.key === "S") {
        if (selected) onSplit(selected.scene.id, playhead - selected.from);
      } else if (e.key === "Backspace" || e.key === "Delete") {
        if (selected) onDelete(selected.scene.id);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) onRedo();
        else onUndo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fps, playhead, playerRef, seek, selected, onSplit, onDelete, onUndo, onRedo]);

  /* --------------------------- kéo đầu đọc --------------------------- */

  const scrubTo = useCallback(
    (clientX: number) => {
      const el = scrollRef.current;
      if (!el) return;
      const x = clientX - el.getBoundingClientRect().left + el.scrollLeft;
      seek((x / pps) * fps);
    },
    [fps, pps, seek],
  );

  useEffect(() => {
    const move = (e: PointerEvent) => scrubbing.current && scrubTo(e.clientX);
    const up = () => (scrubbing.current = false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [scrubTo]);

  /* ------------------------------- kéo mép ------------------------------- */

  const onResizeMove = useCallback(
    (e: PointerEvent) => {
      const r = resizing.current;
      if (!r) return;
      const next = Math.max(
        Math.round(MIN_SECONDS * fps),
        Math.round(r.startFrames + ((e.clientX - r.startX) / pps) * fps),
      );
      onResize(r.id, next);
    },
    [fps, onResize, pps],
  );

  const endResize = useCallback(() => {
    resizing.current = null;
    window.removeEventListener("pointermove", onResizeMove);
    window.removeEventListener("pointerup", endResize);
  }, [onResizeMove]);

  useEffect(() => endResize, [endResize]);

  const startResize = (e: React.PointerEvent, scene: Scene) => {
    e.stopPropagation();
    e.preventDefault();
    resizing.current = {
      id: scene.id,
      startX: e.clientX,
      startFrames: scene.durationInFrames,
    };
    window.addEventListener("pointermove", onResizeMove);
    window.addEventListener("pointerup", endResize);
  };

  /* -------------------------------- vẽ ---------------------------------- */

  const ticks = useMemo(() => {
    // Mốc thưa dần khi thu nhỏ, để chữ không chồng lên nhau.
    const stepSec = pps > 60 ? 1 : pps > 26 ? 2 : pps > 12 ? 5 : 10;
    const out: number[] = [];
    for (let t = 0; t <= totalSeconds; t += stepSec) out.push(t);
    return out;
  }, [pps, totalSeconds]);

  const btn =
    "rounded-md border border-[var(--color-line)] bg-[var(--color-panel-2)] px-2.5 py-1.5 text-xs font-semibold transition hover:border-[var(--color-brand)] disabled:cursor-not-allowed disabled:opacity-35";

  return (
    <div>
      {/* ------------------------------ điều khiển ------------------------------ */}
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
        <button className={btn} onClick={() => jumpCut(-1)} title="Nhát cắt trước">
          ⏮
        </button>
        <button
          className={btn}
          onClick={() => playerRef.current?.toggle()}
          title="Phát / dừng (Space)"
        >
          {playing ? "⏸" : "▶"}
        </button>
        <button className={btn} onClick={() => jumpCut(1)} title="Nhát cắt sau">
          ⏭
        </button>

        <span className="ml-1 rounded-md bg-[var(--color-panel-2)] px-2.5 py-1.5 font-mono text-xs tabular-nums">
          {timecode(playhead, fps)}
          <span className="text-[var(--color-muted)]">
            {" / "}
            {timecode(totalFrames, fps)}
          </span>
        </span>

        <span className="mx-1 h-5 w-px bg-[var(--color-line)]" />

        <button
          className={btn}
          disabled={!selected || playhead <= selected.from + fps * MIN_SECONDS || playhead >= selected.to - fps * MIN_SECONDS}
          onClick={() => selected && onSplit(selected.scene.id, playhead - selected.from)}
          title="Tách cảnh tại đầu đọc (S)"
        >
          Tách
        </button>
        <button
          className={btn}
          disabled={!selected}
          onClick={() => selected && onDuplicate(selected.scene.id)}
        >
          Nhân đôi
        </button>
        <button
          className={btn}
          disabled={!selected}
          onClick={() => selected && onInsertAfter(selected.i)}
        >
          Chèn cảnh
        </button>
        <button
          className={`${btn} hover:!border-red-500`}
          disabled={!selected || scenes.length <= 1}
          onClick={() => selected && onDelete(selected.scene.id)}
          title="Xoá cảnh (Delete)"
        >
          Xoá
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--color-line)]" />

        <button className={btn} disabled={!canUndo} onClick={onUndo} title="Hoàn tác (⌘Z)">
          ↶
        </button>
        <button className={btn} disabled={!canRedo} onClick={onRedo} title="Làm lại (⇧⌘Z)">
          ↷
        </button>

        <label className="ml-auto flex items-center gap-2 text-[11px] text-[var(--color-muted)]">
          Phóng
          <input
            type="range"
            min={6}
            max={110}
            value={pps}
            onChange={(e) => setPps(Number(e.target.value))}
            className="w-28"
          />
        </label>
      </div>

      {/* -------------------------------- các làn -------------------------------- */}
      <div
        ref={scrollRef}
        className="relative overflow-x-auto rounded-lg border border-[var(--color-line)] bg-[var(--color-panel-2)]"
      >
        <div style={{ width: trackWidth }} className="relative">
          {/* Thước. Kéo trên đây để tua. */}
          <div
            onPointerDown={(e) => {
              scrubbing.current = true;
              scrubTo(e.clientX);
            }}
            style={{ height: RULER_H }}
            className="relative cursor-ew-resize border-b border-[var(--color-line)]"
          >
            {ticks.map((t) => (
              <div
                key={t}
                style={{ left: t * pps }}
                className="absolute top-0 h-full border-l border-[var(--color-line)] pl-1 text-[9px] leading-[22px] text-[var(--color-muted)]"
              >
                {t}s
              </div>
            ))}
          </div>

          {/* Làn HÌNH. */}
          <div style={{ height: LANE_H }} className="relative">
            {blocks.map(({ scene, i, from }) => {
              const isSel = scene.id === selectedId;
              return (
                <div
                  key={scene.id}
                  draggable
                  onDragStart={() => setDragFrom(i)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(i);
                  }}
                  onDragEnd={() => {
                    if (dragFrom !== null && dragOver !== null && dragFrom !== dragOver)
                      onReorder(dragFrom, dragOver);
                    setDragFrom(null);
                    setDragOver(null);
                  }}
                  onClick={() => {
                    onSelect(scene.id);
                    seek(from);
                  }}
                  title={`${i + 1}. ${SCENE_ROLE_LABEL[scene.role]} · ${(
                    scene.durationInFrames / fps
                  ).toFixed(1)}s`}
                  style={{
                    left: xOf(from) + 1,
                    width: Math.max(xOf(scene.durationInFrames) - 2, 8),
                  }}
                  className={`group absolute top-1 flex h-[calc(100%-8px)] cursor-grab flex-col justify-between overflow-hidden rounded-md border px-1.5 py-1 active:cursor-grabbing ${
                    isSel
                      ? "border-[var(--color-accent)] bg-[var(--color-panel)] ring-1 ring-[var(--color-accent)]"
                      : "border-[var(--color-line)] bg-[var(--color-panel)]"
                  } ${dragOver === i && dragFrom !== null && dragFrom !== i ? "ring-2 ring-[var(--color-brand)]" : ""}`}
                >
                  <div className="line-clamp-2 text-[10px] font-bold leading-tight">
                    {i + 1}. {scene.onScreenText || scene.kicker || scene.narration || "—"}
                  </div>
                  <div className="truncate text-[9px] text-[var(--color-muted)]">
                    {scene.videoUrl ? "clip AI" : scene.mediaId ? "ảnh" : "đồ hoạ"}
                    {" · "}
                    {(scene.durationInFrames / fps).toFixed(1)}s
                  </div>
                  <div
                    onPointerDown={(e) => startResize(e, scene)}
                    title="Kéo để chỉnh thời lượng"
                    className="absolute right-0 top-0 h-full w-[6px] cursor-ew-resize group-hover:bg-[var(--color-accent)]/60"
                  />
                </div>
              );
            })}
          </div>

          {/* Làn LỜI. Vẽ đúng chỗ file giọng thật chạy, kể cả khi nó tràn cảnh. */}
          <div
            style={{ height: VOICE_H }}
            className="relative border-t border-[var(--color-line)]"
          >
            {blocks.map(({ scene, from }) => {
              if (!scene.audioSeconds) return null;
              const start = from + LEAD_IN * fps;
              const len = scene.audioSeconds * fps;
              const over = start + len > from + scene.durationInFrames + 1;
              return (
                <div
                  key={scene.id}
                  style={{ left: xOf(start), width: Math.max(xOf(len), 3) }}
                  title={`${scene.audioSeconds.toFixed(2)}s${over ? " — tràn khỏi cảnh, lời sẽ bị cắt" : ""}`}
                  className={`absolute top-1 h-[calc(100%-8px)] rounded-sm ${
                    over ? "bg-red-500" : "bg-[var(--color-brand)]"
                  }`}
                />
              );
            })}
            <span className="pointer-events-none absolute left-1 top-0 text-[9px] leading-[26px] text-[var(--color-muted)]">
              LỜI
            </span>
          </div>

          {/* Làn NHẠC — một dải liền, vì nhạc chạy xuyên qua mọi nhát cắt. */}
          <div
            style={{ height: MUSIC_H }}
            className="relative border-t border-[var(--color-line)]"
          >
            {music?.url ? (
              <div
                style={{ width: trackWidth - 4, opacity: 0.25 + music.gain }}
                className="absolute left-0.5 top-1 h-[calc(100%-8px)] rounded-sm bg-[var(--color-accent)]"
                title={`Nhạc nền · ${Math.round(music.gain * 100)}%${music.duck ? " · tự hạ khi có lời" : ""}`}
              />
            ) : null}
            <span className="pointer-events-none absolute left-1 top-0 text-[9px] leading-[22px] text-[var(--color-muted)]">
              NHẠC{music?.url ? "" : " — chưa có"}
            </span>
          </div>

          {/* Đầu đọc, xuyên qua cả ba làn. */}
          <div
            style={{ left: xOf(playhead) }}
            className="pointer-events-none absolute top-0 z-10 h-full w-[2px] bg-[var(--color-accent)]"
          >
            <div className="-ml-[5px] h-2.5 w-3 rounded-b-sm bg-[var(--color-accent)]" />
          </div>
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[var(--color-muted)]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[8px] w-6 rounded-sm bg-[var(--color-brand)]" />
          giọng đọc
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[8px] w-6 rounded-sm bg-red-500" />
          lời tràn khỏi cảnh — sẽ bị cắt
        </span>
        <span className="ml-auto">
          Space phát · ←→ từng khung · ⇧←→ từng giây · S tách · Delete xoá · ⌘Z hoàn tác
        </span>
      </div>
    </div>
  );
}
