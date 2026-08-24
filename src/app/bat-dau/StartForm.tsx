"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, Card, Field } from "@/components/ui";
import { SUBJECT_KIND_LABEL, type SubjectKind } from "@/lib/types";

interface SubjectLite {
  id: string;
  name: string;
  parentName: string;
  kind: SubjectKind;
  mediaCount: number;
}

interface RecipeLite {
  id: string;
  name: string;
  description: string;
  kinds: SubjectKind[];
  targetSeconds: number;
  hooks: Array<{ id: string; label: string; note: string }>;
}

export function StartForm({
  subjects,
  recipes,
}: {
  subjects: SubjectLite[];
  recipes: RecipeLite[];
}) {
  const router = useRouter();
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const subject = subjects.find((s) => s.id === subjectId);

  const available = useMemo(
    () => recipes.filter((r) => (subject ? r.kinds.includes(subject.kind) : true)),
    [recipes, subject],
  );

  const [recipeId, setRecipeId] = useState(available[0]?.id ?? "");
  const recipe = available.find((r) => r.id === recipeId) ?? available[0];
  const [hookId, setHookId] = useState(recipe?.hooks[0]?.id ?? "");

  // Đổi hồ sơ có thể làm công thức đang chọn không còn hợp loại.
  const effectiveRecipe = recipe ?? available[0];
  const effectiveHook =
    effectiveRecipe?.hooks.find((h) => h.id === hookId) ??
    effectiveRecipe?.hooks[0];

  async function create() {
    if (!subject || !effectiveRecipe) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        subjectId: subject.id,
        recipeId: effectiveRecipe.id,
        hookId: effectiveHook?.id,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Không tạo được bản dựng.");
      setBusy(false);
      return;
    }
    router.push(`/du-an/${data.id}`);
  }

  return (
    <div className="space-y-4">
      <Card className="p-6">
        <Field label="1 — Hồ sơ">
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              const next = subjects.find((s) => s.id === e.target.value);
              const fits = recipes.filter((r) =>
                next ? r.kinds.includes(next.kind) : true,
              );
              setRecipeId(fits[0]?.id ?? "");
              setHookId(fits[0]?.hooks[0]?.id ?? "");
            }}
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {SUBJECT_KIND_LABEL[s.kind]} · {s.name}
                {s.parentName ? ` — ${s.parentName}` : ""}
              </option>
            ))}
          </select>
        </Field>

        {subject && subject.mediaCount === 0 ? (
          <p className="rounded-lg border border-amber-900/50 bg-amber-950/30 px-3.5 py-2.5 text-xs leading-relaxed text-amber-300">
            Hồ sơ này chưa có ảnh. Video vẫn dựng được — các cảnh sẽ dùng nền
            màu thương hiệu — nhưng ảnh thật của khoa/xưởng sẽ thuyết phục hơn
            nhiều. Bạn thêm ảnh ở trang Hồ sơ.
          </p>
        ) : null}
      </Card>

      <Card className="p-6">
        <label className="mb-3 block">2 — Công thức</label>
        <div className="space-y-2.5">
          {available.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setRecipeId(r.id);
                setHookId(r.hooks[0]?.id ?? "");
              }}
              className={`w-full rounded-xl border p-4 text-left transition ${
                effectiveRecipe?.id === r.id
                  ? "border-[var(--color-brand)] bg-[var(--color-panel-2)]"
                  : "border-[var(--color-line)] hover:border-[var(--color-muted)]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">{r.name}</span>
                <span className="text-xs text-[var(--color-muted)]">
                  ~{r.targetSeconds}s · dọc 9:16
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
                {r.description}
              </p>
            </button>
          ))}
        </div>
      </Card>

      {effectiveRecipe ? (
        <Card className="p-6">
          <label className="mb-1 block">3 — Cách mở đầu</label>
          <p className="mb-3 text-xs leading-relaxed text-[var(--color-muted)]">
            Ba giây đầu quyết định người xem ở lại hay lướt qua. Đây là lựa chọn
            quan trọng nhất của cả video.
          </p>
          <div className="space-y-2.5">
            {effectiveRecipe.hooks.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setHookId(h.id)}
                className={`w-full rounded-xl border p-4 text-left transition ${
                  effectiveHook?.id === h.id
                    ? "border-[var(--color-brand)] bg-[var(--color-panel-2)]"
                    : "border-[var(--color-line)] hover:border-[var(--color-muted)]"
                }`}
              >
                <span className="text-sm font-bold">{h.label}</span>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-muted)]">
                  {h.note}
                </p>
              </button>
            ))}
          </div>
        </Card>
      ) : null}

      {error ? (
        <p className="rounded-lg border border-red-900/50 bg-red-950/30 px-3.5 py-2.5 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button
          variant="accent"
          onClick={create}
          disabled={busy || !subject || !effectiveRecipe}
        >
          {busy ? "Đang dựng…" : "Dựng storyboard nháp"}
        </Button>
      </div>
    </div>
  );
}
