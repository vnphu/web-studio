"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";

export function NewSubjectButtons() {
  const router = useRouter();
  const [busy, setBusy] = useState("");

  async function create(payload: Record<string, unknown>, tag: string) {
    setBusy(tag);
    const res = await fetch("/api/subjects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    setBusy("");
    if (res.ok) router.push(`/ho-so/${data.id}`);
  }

  return (
    <div className="flex shrink-0 gap-2">
      <Button
        onClick={() => create({ sample: true }, "sample")}
        disabled={busy !== ""}
      >
        {busy === "sample" ? "Đang nạp…" : "Nạp hồ sơ mẫu"}
      </Button>
      <Button
        variant="accent"
        onClick={() => create({ kind: "khoa" }, "blank")}
        disabled={busy !== ""}
      >
        {busy === "blank" ? "Đang tạo…" : "Hồ sơ mới"}
      </Button>
    </div>
  );
}
