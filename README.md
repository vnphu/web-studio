# Studio AI

Studio nội bộ sản xuất video ngắn dọc 9:16 giới thiệu **khoa, trường, sản phẩm, doanh nghiệp**. Tiếng Việt.

Nguyên tắc: **một công thức × nhiều hồ sơ = hàng loạt video** cùng nhịp, cùng bộ nhận diện.

## Chạy

```bash
npm install
npm run dev          # http://localhost:4400
npm run studio       # Remotion Studio, để nghịch riêng phần dựng video
```

Khoá API (tuỳ chọn — thiếu vẫn dùng được, chỉ mất hai nút):

```bash
cp .env.example .env.local
```

| Biến | Dùng cho | Thiếu thì sao |
|---|---|---|
| `ANTHROPIC_API_KEY` | Nút “Nhờ Claude viết lại lời” | Vẫn có lời nháp do công thức sinh ra |
| `ELEVENLABS_API_KEY` | Nút “Sinh giọng đọc” — **ưu tiên** | Rơi về Gemini |
| `GEMINI_API_KEY` | Giọng đọc, phương án dự phòng | Thời lượng cảnh vẫn đúng, chỉ là video câm |
| `FAL_KEY` | Nút “Sinh clip AI” (nấc 3) | Cảnh dừng ở nấc 2 |

## Trình dựng theo thời gian

Danh sách cảnh ở cột phải là chỗ **sửa nội dung**; thanh thời gian là chỗ **sửa nhịp**. Hai việc khác nhau nên có hai hình dạng khác nhau: đọc lời thì đọc dọc, còn cảm nhận nhịp thì phải thấy các cảnh dài ngắn cạnh nhau theo tỉ lệ thật.

**Ba làn song song**, vì đó là ba dòng thời gian độc lập:

| Làn | Nội dung |
|---|---|
| HÌNH | ảnh, clip AI, hoặc nền đồ hoạ — cắt theo cảnh |
| LỜI | file giọng, vào trễ 0,3 giây so với mép cảnh |
| NHẠC | một file chạy xuyên qua mọi nhát cắt |

Nhồi cả ba vào một hàng thì mất thứ quan trọng nhất: **chỗ lời tràn khỏi cảnh chứa nó**. Vạch đỏ ở làn LỜI báo lời sẽ bị cắt giữa câu — thấy trước khi render, không phải sau.

Thao tác: kéo khối đổi thứ tự · kéo mép chỉnh dài · kéo thước để tua · `Space` phát · `←→` từng khung · `⇧←→` từng giây · `S` tách · `Delete` xoá · `⌘Z` hoàn tác.

Ba quy tắc trong các thao tác:

1. **Tách cảnh giữ lời ở nửa đầu**, nửa sau thành cảnh câm. Chia đôi file giọng theo thời gian là chia giữa một từ — cách duy nhất đúng là viết lại lời cho hai nửa rồi đọc lại.
2. **Nhân đôi không nhân clip AI.** Hai cảnh liền nhau phát đúng một đoạn phim y hệt là lỗi, không phải tính năng.
3. **Hoàn tác chỉ quay ngược storyboard**, không quay ngược sổ chi phí và trạng thái render. Hoàn tác mà xoá dòng chi phí của clip đã sinh thì sổ sai còn tiền vẫn mất.

## Chi phí

Hai nút tốn tiền: **Sinh giọng đọc** và **Sinh clip AI**. Render chạy trên máy nên bằng không.

Số đã tiêu hiện ngay trên **header ở mọi trang**, và chi tiết từng bản dựng nằm dưới khung xem trước. Đơn giá **không cắm cứng** — nó lấy `next_invoice.subtotal_cents ÷ character_limit` từ tài khoản ElevenLabs mỗi lần mở trang, nên đổi gói cước là panel tự đúng.

Hai quy tắc trong sổ (`src/lib/chi-phi.ts`):

1. **Clip AI ghi sổ TRƯỚC khi biết kết quả.** fal.ai tính theo lượt gửi, không theo lượt thành công — và chế độ hỏng khó chịu nhất là báo hoàn tất mà không kèm video, lúc đó hệ thống render lại bằng model dự phòng và tiền mất hai lần.
2. **Clip AI không quy ra tiền.** fal tính theo giây và theo model, không có đường đọc đơn giá qua API. Bịa một con số còn tệ hơn để trống, vì nó trông như đã kiểm chứng. Panel chỉ đếm lượt và quy về "bằng mấy lượt bậc rẻ nhất".

## Ba khái niệm

| | Là gì | Ở đâu |
|---|---|---|
| **Công thức** | Bộ xương video tái sử dụng: các cảnh, vai trò, chuyển động | `src/lib/recipes.ts` |
| **Hồ sơ** | Dữ liệu về một khoa/trường/doanh nghiệp + kho ảnh | `data/subjects/*.json` |
| **Bản dựng** | Công thức × Hồ sơ, đi qua 4 cổng duyệt | `data/jobs/*.json` |

## Bốn cổng duyệt

```
Kịch bản  →  Storyboard  →  Hình ảnh  →  Xuất bản
   ↑             ↑             ↑            ↑
 chỉ tốn chữ, sửa thoải mái            tốn tài nguyên
```

Khung xem trước dùng `@remotion/player`: video thật, kéo tua được, **không render**. Chỉ cổng cuối mới thật sự dựng file.

## Vì sao thời lượng cảnh tự chạy theo lời đọc

Thời lượng mỗi cảnh suy từ số chữ (4,2 âm tiết/giây — nhịp đọc tiếng Việt tự nhiên). Nghĩa là **hình dựng trước vẫn khớp nhịp trước khi có giọng**.

Khi bấm “Sinh giọng đọc”, thời lượng chuyển sang **đo bằng file thật** (`durationSource: "measured"`). Vì hai con số vốn sát nhau, storyboard đã dựng không phải làm lại — đây là toàn bộ lý do của thiết kế này.

Sửa lời sau khi đã có giọng → cảnh tự quay về chế độ ước lượng và giao diện báo “giọng đã cũ”.

## Ba quy tắc được ép cứng trong code

1. **Không bịa số liệu.** Hồ sơ không có số liệu xác minh thì cảnh số liệu tự chuyển sang logo doanh nghiệp; không có cả hai thì cảnh biến mất. Prompt gửi Claude cũng cấm tuyệt đối việc tự nghĩ ra con số.
2. **Ngân sách chữ.** Mỗi cảnh có trần số chữ suy từ thời lượng. Vượt trần là giọng bị cắt giữa câu — giao diện cảnh báo ngay khi gõ.
3. **Vùng an toàn 9:16.** TikTok/Reels/Shorts phủ giao diện lên đáy và cạnh phải video. Chữ luôn nằm trong vùng an toàn (`src/remotion/theme.ts` → `SAFE`).

## Khung sản xuất hình

Nguyên tắc gốc: **không bao giờ phóng ảnh vượt độ phân giải gốc của nó.**

Ảnh tư liệu thực tế gần như luôn là ảnh ngang. Ép ảnh 1280×720 phủ kín khung dọc 1080×1920 là phóng 2,67 lần — nhoè, và mọi chuyển động camera đều lộ răng cưa. Lối thoát không nằm ở chỗ chuyển động khéo hơn, mà ở chỗ thôi bắt ảnh phủ kín khung.

`src/remotion/components/Plate.tsx` tự chọn một trong ba cách đặt, thuần số học trên độ phân giải thật — người dùng không phải khai gì:

| Cách đặt | Khi nào | Vì sao |
|---|---|---|
| **Tràn khung** | Ảnh dọc hoặc đủ lớn (phóng ≤ 1,15×) | Đắm nhất, dùng được thì dùng |
| **Cửa sổ phim** | Ảnh ngang (phóng theo bề ngang ≤ 1,35×) | Cùng tấm ảnh đó đặt vào cửa sổ rộng 1080 là **thu nhỏ** — sắc nét tuyệt đối, và vì không phóng quá cỡ nên **chuyển động camera dùng lại được** |
| **Thẻ tư liệu** | Ảnh quá nhỏ | Thừa nhận nó là ảnh lưu trữ. Phóng lên cho hoành tráng chỉ tổ khoe chỗ vỡ |

Ràng buộc kỹ thuật tệ nhất trở thành ngôn ngữ hình.

**Lớp phim** (`src/remotion/look.ts`) áp cho **mọi** cảnh, kể cả nền màu và clip AI — áp chọn lọc là hỏng, vì mắt bắt được ngay chỗ nào có chỗ nào không:

1. **Chỉnh màu** — hai lớp `soft-light` (bóng lạnh, sáng ấm) kéo mọi nguồn ảnh về cùng một tông. Đây là thứ khiến tám tấm ảnh chụp ở bốn thời điểm trông như cùng một bộ phim.
2. **Quầng sáng** — bản sao ảnh làm mờ, chồng `screen`, nên chỉ vùng vốn sáng mới loang. Cứu đúng chỗ ảnh điện thoại yếu nhất: hồ quang hàn, nắng gắt.
3. **Tối góc** — dồn mắt vào giữa, giấu rìa lộn xộn.
4. **Hạt phim** — sinh một lần bằng `feTurbulence` rồi lát nền, đổi vị trí mỗi khung. Hạt đứng yên trông như vết bẩn ống kính; hạt nhảy mới ra phim.

Hạt và tối góc nằm **ngoài** vòng lặp cảnh, để chúng liên tục qua các nhát cắt.

- Chuyển động có **easing** (`Easing.bezier(0.33, 0, 0.18, 1)`), **một** lệnh camera mỗi cảnh. Biên độ tự suy từ dư địa độ phân giải còn lại.
- Chữ **lộ dần sau mép cắt**, không mờ dần — mờ dần là ngôn ngữ trình chiếu, lộ dần là ngôn ngữ title phim. Cùng chi phí.
- Khối chữ neo **ngay dưới đáy ảnh**, không thả xuống đáy khung: thả xuống đáy thì hình và chữ hở nhau 300px và đọc ra là hai khối rời.
- Cảnh không có chữ thì ảnh về **tâm quang học**, không neo mép trên.
- Chuyển cảnh là **cắt thẳng**. Không hiệu ứng chuyển cảnh.

## Cấu trúc

```
src/
  lib/          types, recipes, timing, store, claude, tts, render
  remotion/     composition, components, theme
  app/          Next.js App Router (giao diện + API)
data/           hồ sơ và bản dựng (JSON)
public/media/   ảnh đã tải lên
public/giong/   file giọng đọc
renders/        MP4 xuất ra — cố ý nằm ngoài public/ để Remotion không
                đóng gói lại toàn bộ video cũ vào mỗi lần bundle
```

## Ba nấc chất lượng hình

Mỗi cảnh tự chọn nấc cao nhất mà nó có:

| Nấc | Là gì | Chi phí | Trông thế nào |
|---|---|---|---|
| 1 | Nền màu thương hiệu + motion graphics | 0 | Sạch, nhưng không có cảnh quay |
| 2 | Ảnh thật + Ken Burns / dolly có phối cảnh | 0 | “Ảnh được làm động” — vẫn không phải cảnh quay |
| 3 | **Clip AI (image-to-video)** | Tốn tiền từng cảnh | Chuyển động thật, có thị sai, **giống quay phim** |

Nấc 2 dù easing khéo đến đâu cũng không thành nấc 3: biến đổi một ảnh phẳng bằng CSS không sinh ra khung hình mới. Muốn “từ xa lại gần” thật thì phải lên nấc 3.

## Bài học rút từ `polaris-studio-engine`

Một pipeline đã chạy thật và đã trả giá. Những điều dưới đây được áp thẳng vào code này:

1. **Không dùng Veo.** Repo đó cấm tuyệt đối — kiểm duyệt thất thường và lỗi `Failed-to-download` gây tính tiền hai lần. Hệ thống này đi qua fal.ai.
2. **Không gọi thẳng BytePlus/ModelArk.** Gói “miễn phí” vẫn bị tính phí rồi khoá tài khoản. Đi qua fal.ai.
3. **Chuỗi dự phòng là bắt buộc.** Chế độ hỏng khó lường nhất không phải lỗi HTTP mà là tác vụ báo `COMPLETED` nhưng không kèm video (kiểm duyệt nuốt kết quả). Phải bắt riêng và render lại bằng model khác — `src/lib/clip.ts` có đúng nhánh đó.
4. **Công thức prompt Jimeng 6 bước.** Chủ thể + hành động + bối cảnh CÓ ánh sáng + **một** lệnh camera + phong cách + negatives. Nhiều lệnh camera là hình giật. Một dòng ánh sáng ăn đứt mười tính từ.
5. **Giọng tiếng Việt phải là giọng native.** Giọng đa ngôn ngữ đọc tiếng Việt bị lơ lớ — repo đó ghi rõ đã bị bắt lỗi. Bài học này **đã được áp**: có `ELEVENLABS_API_KEY` thì hệ thống tự dùng ElevenLabs (chọn được giọng verified `vi`), Gemini chỉ còn là phương án dự phòng. Cả hai đường đều trả WAV 24kHz nên phần còn lại không cần biết giọng đến từ đâu.
6. **TTS lỗi phải dừng, tuyệt đối không tái dùng file giọng cũ.** Cơ chế dấu vân trong hệ thống này chặn đúng chuyện đó.

## Bước tiếp theo

- Nhạc nền: dùng thư viện có bản quyền, **không dùng AI sinh nhạc** cho video thương mại.
- Nhiều người dùng: thay `src/lib/store.ts` bằng Postgres, phần còn lại không đổi.
- Render hàng loạt: chuyển sang Remotion Lambda khi cần dựng nhiều video cùng lúc.
- Kiểm tra giấy phép Remotion (`remotion.dev/license`) trước khi dùng ở quy mô công ty.
