import React from "react";
import Link from "next/link";
import { fetchAccount, jobCost, totalSpend } from "@/lib/chi-phi";
import { listJobs } from "@/lib/store";

/**
 * Chi phí đã tiêu, hiện trên header ở mọi trang.
 *
 * Vì sao nó phải nằm ở header chứ không nằm trong một trang báo cáo riêng: hai
 * nút duy nhất tốn tiền trong studio này — sinh giọng và sinh clip AI — đều
 * bấm được từ trang bản dựng. Con số phải nằm trong tầm mắt lúc người ta sắp
 * bấm, không nằm ở nơi phải chủ động đi tìm sau khi đã tiêu.
 */
export async function HeaderSpend() {
  const [jobs, account] = await Promise.all([listJobs(), fetchAccount()]);
  const total = totalSpend(jobs.map((j) => j.spend));
  const cost = jobCost(total, account);

  if (cost.ttsCharacters === 0 && cost.clipCount === 0) return null;

  const usd =
    cost.ttsUsd === null
      ? null
      : cost.ttsUsd < 0.01
        ? "<$0,01"
        : `$${cost.ttsUsd.toFixed(2).replace(".", ",")}`;

  const remaining = account ? account.limit - account.used : 0;
  const lowQuota = account ? remaining / Math.max(account.limit, 1) < 0.15 : false;

  return (
    <Link
      href="/"
      title={
        `Giọng đọc: ${cost.ttsCharacters.toLocaleString("vi-VN")} ký tự` +
        ` trong ${cost.ttsCalls} lượt gọi\n` +
        `Clip AI: ${cost.clipCount} lượt\n` +
        (account
          ? `Còn ${remaining.toLocaleString("vi-VN")} / ${account.limit.toLocaleString("vi-VN")} credit`
          : "")
      }
      className="ml-auto flex shrink-0 items-center gap-3 rounded-lg border border-[var(--color-line)] bg-[var(--color-panel-2)] px-3 py-1.5 transition hover:border-[var(--color-brand)]"
    >
      <div className="text-right leading-tight">
        <div className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
          Đã tiêu
        </div>
        <div className="text-sm font-bold tabular-nums">
          {usd ?? "—"}
          {cost.clipCount > 0 ? (
            <span className="ml-1.5 text-[11px] font-semibold text-[var(--color-accent)]">
              + {cost.clipCount} clip
            </span>
          ) : null}
        </div>
      </div>

      {account ? (
        <div className="border-l border-[var(--color-line)] pl-3 text-right leading-tight">
          <div className="text-[10px] uppercase tracking-wider text-[var(--color-muted)]">
            Còn lại
          </div>
          <div
            className={`text-sm font-bold tabular-nums ${
              lowQuota ? "text-[var(--color-accent)]" : ""
            }`}
          >
            {Math.round(remaining / 1000)}k
          </div>
        </div>
      ) : null}
    </Link>
  );
}
