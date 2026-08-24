import React from "react";
import { Card } from "@/components/ui";
import { fetchAccount, jobCost } from "@/lib/chi-phi";
import type { Job } from "@/lib/types";

/**
 * Bảng chi phí của một bản dựng.
 *
 * Server component: đơn giá đọc thẳng từ hoá đơn ElevenLabs mỗi lần mở trang,
 * nên không có con số nào bị đóng băng trong code rồi sai âm thầm khi đổi gói.
 *
 * Cố ý KHÔNG quy clip AI ra tiền. fal.ai tính theo giây video và theo model,
 * không có đường đọc đơn giá qua API — bịa một con số ở đây còn tệ hơn không
 * hiện gì, vì nó trông như đã kiểm chứng.
 */
export async function SpendPanel({ job }: { job: Job }) {
  const account = await fetchAccount();
  const cost = jobCost(job.spend, account);

  if (cost.ttsCharacters === 0 && cost.clipCount === 0) return null;

  const usd = (n: number) =>
    n < 0.01 ? `<$0,01` : `$${n.toFixed(2).replace(".", ",")}`;

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="text-sm font-bold">Chi phí đã dùng</h3>
        <span className="text-[11px] text-[var(--color-muted)]">
          bản dựng này
        </span>
      </div>

      <div className="space-y-2.5 text-sm">
        {cost.ttsCharacters > 0 ? (
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="font-semibold">Giọng đọc</div>
              <div className="text-[11px] text-[var(--color-muted)]">
                {cost.ttsCharacters.toLocaleString("vi-VN")} ký tự ·{" "}
                {cost.ttsCalls} lượt gọi · {job.spend.ttsModel || "—"}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="font-bold tabular-nums">
                {cost.ttsUsd === null ? "—" : usd(cost.ttsUsd)}
              </div>
              <div className="text-[11px] text-[var(--color-muted)] tabular-nums">
                {cost.ttsCredits.toLocaleString("vi-VN")} credit
              </div>
            </div>
          </div>
        ) : null}

        {cost.clipCount > 0 ? (
          <div className="flex items-baseline justify-between gap-3 border-t border-[var(--color-line)] pt-2.5">
            <div>
              <div className="font-semibold">Clip AI</div>
              <div className="text-[11px] text-[var(--color-muted)]">
                {cost.clipCount} lượt · bằng {cost.clipUnits.toFixed(0)} lượt bậc rẻ nhất
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-[11px] text-[var(--color-muted)]">
                xem fal.ai
                <br />
                /dashboard/usage
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {account ? (
        <div className="mt-3 border-t border-[var(--color-line)] pt-2.5 text-[11px] text-[var(--color-muted)]">
          Tài khoản {account.tier}:{" "}
          <span className="tabular-nums text-white">
            {account.used.toLocaleString("vi-VN")}
          </span>
          {" / "}
          <span className="tabular-nums">
            {account.limit.toLocaleString("vi-VN")}
          </span>{" "}
          credit · hoá đơn kỳ tới {usd(account.invoiceUsd)}
          {account.usdPerCredit > 0 ? (
            <>
              {" "}
              · còn đủ cho ~
              <span className="tabular-nums text-white">
                {cost.ttsCredits > 0
                  ? Math.floor(
                      (account.limit - account.used) / cost.ttsCredits,
                    )
                  : "—"}
              </span>{" "}
              video như bản này
            </>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
