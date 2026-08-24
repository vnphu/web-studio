import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import Link from "next/link";
import { HeaderSpend } from "./HeaderSpend";
import "./globals.css";

const font = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Studio AI — Sản xuất video ngắn",
  description:
    "Studio nội bộ: một công thức, nhiều hồ sơ, hàng loạt video giới thiệu trường, khoa, sản phẩm, doanh nghiệp.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body className={font.className}>
        <header className="border-b border-[var(--color-line)] bg-[var(--color-panel)]">
          <div className="mx-auto flex max-w-[1400px] items-center gap-8 px-6 py-4">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--color-accent)] text-sm font-extrabold text-black">
                S
              </span>
              <span className="text-[15px] font-bold tracking-tight">
                Studio AI
              </span>
            </Link>
            <nav className="flex gap-1 text-sm">
              <Link
                href="/"
                className="rounded-lg px-3 py-1.5 text-[var(--color-muted)] transition hover:bg-[var(--color-panel-2)] hover:text-white"
              >
                Bản dựng
              </Link>
              <Link
                href="/ho-so"
                className="rounded-lg px-3 py-1.5 text-[var(--color-muted)] transition hover:bg-[var(--color-panel-2)] hover:text-white"
              >
                Hồ sơ
              </Link>
              <Link
                href="/cong-thuc"
                className="rounded-lg px-3 py-1.5 text-[var(--color-muted)] transition hover:bg-[var(--color-panel-2)] hover:text-white"
              >
                Công thức
              </Link>
            </nav>

            {/* Chi phí nằm cạnh điều hướng, không giấu trong trang báo cáo:
                hai nút tốn tiền đều ở trang bản dựng, nên con số phải trong
                tầm mắt LÚC SẮP BẤM. */}
            <HeaderSpend />
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
