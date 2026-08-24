import type { GenreBrief } from "./author";
import type { SubjectKind } from "./types";

/**
 * Thể loại = LUẬT, không phải khung cảnh.
 *
 * Đây là thứ thay thế cho "công thức" cũ. Công thức cũ liệt kê sẵn từng cảnh
 * nên kịch bản ra đúng form mà vô hồn. Thể loại chỉ nói: người xem là ai, video
 * phải làm được gì, luật nào phải theo, cấm gì — rồi để người viết tự dựng mạch.
 *
 * Thêm thể loại mới chỉ là thêm một mục vào danh sách này. Không cần đụng tới
 * phần dựng hình, phần tính nhịp hay phần render.
 */

export interface Genre extends GenreBrief {
  description: string;
  kinds: SubjectKind[];
}

const VERTICAL = { width: 1080, height: 1920, fps: 30 };

export const GENRES: Genre[] = [
  {
    id: "khoa-nghe",
    name: "Giới thiệu khoa nghề",
    description:
      "Video tuyển sinh cho một khoa hoặc một trường nghề. Nói với học sinh lớp 12 đang phân vân giữa đại học và học nghề.",
    kinds: ["khoa", "truong"],
    ...VERTICAL,
    targetSeconds: 50,
    pace: 1.05,
    audience: `Học sinh lớp 12, mười bảy mười tám tuổi, đang lướt TikTok vào buổi tối. Trong đầu có đúng bốn câu hỏi: học xong có xin được việc không, lương bao nhiêu, học có khó không, học mấy năm. Các em vừa lo trượt đại học vừa sợ học nghề bị coi thường — nỗi sợ thứ hai ít ai nói ra nhưng có thật.`,
    goal: `Làm các em thấy học nghề là một LỰA CHỌN, không phải phương án dự phòng khi thất bại. Kết thúc video, các em phải nhớ được một điều cụ thể về khoa này — không phải nhớ rằng "khoa này tốt".`,
    rules: `Lợi thế thật của cao đẳng nghề là: học ngắn hơn, chạm máy sớm hơn, ra trường có nghề trong tay. Đừng bắt chước giọng của đại học.

Tìm chi tiết CỤ THỂ NHẤT trong hồ sơ và lấy nó làm trục — một cái máy do thầy trò tự chế tạo đáng giá hơn mười câu về "trang thiết bị hiện đại".

Xưng hô "bạn". Câu ngắn. Động từ mạnh.`,
    avoid: `Lịch sử thành lập, số lượng giảng viên, thành tích thi đua, "bề dày truyền thống", "môi trường năng động", "đội ngũ tận tâm". Đó là ngôn ngữ báo cáo — người xem bỏ đi ở giây thứ hai.

Đừng liệt kê tên máy móc thành nhiều cảnh liên tiếp. Dồn lại một cảnh và nói cái đó cho người học ĐƯỢC GÌ.`,
  },

  {
    id: "doanh-nghiep",
    name: "Giới thiệu doanh nghiệp / sản phẩm",
    description:
      "Quảng cáo ngắn cho một doanh nghiệp hoặc sản phẩm. Cấu trúc hướng chuyển đổi.",
    kinds: ["doanh-nghiep", "san-pham"],
    ...VERTICAL,
    targetSeconds: 40,
    pace: 1,
    audience: `Khách hàng tiềm năng đang lướt mạng xã hội, chưa biết gì về thương hiệu này và không có ý định tìm hiểu. Bạn có ba giây để họ dừng lại.`,
    goal: `Dừng lướt, tạo khao khát, thúc một hành động cụ thể. Người xem phải hiểu được sản phẩm này giải quyết vấn đề gì CỦA HỌ.`,
    rules: `Chọn một khung: vấn đề → khoét sâu → giải pháp; hoặc trước → sau → nhờ đâu; hoặc hook → câu chuyện → ưu đãi.

Lợi ích trước tính năng, luôn luôn. Một thông điệp mỗi cảnh. Mỗi khẳng định phải kiểm chứng được: con số, mốc thời gian, tên khách hàng — không phải tính từ.

Kết bằng một hành động rõ ràng, không phải lời chào.`,
    avoid: `"Chúng tôi tự hào", "uy tín hàng đầu", "chất lượng vượt trội", "giá cả cạnh tranh", năm thành lập, sứ mệnh tầm nhìn. Không ai tin và không ai nhớ.

Đừng để cảnh nào chỉ có logo đứng yên.`,
  },

  {
    id: "nhat-ky",
    name: "Chuỗi tập nhật ký",
    description:
      'Một tập trong chuỗi kiểu "100 ngày làm X". Người xem theo dõi tiến trình, không theo dõi đối tượng.',
    kinds: ["series"],
    ...VERTICAL,
    targetSeconds: 38,
    pace: 1,
    audience: `Người đang muốn làm điều tương tự nhưng chưa dám bắt đầu, hoặc đã bắt đầu và đang bí. Họ xem không phải để học một kỹ thuật, mà để biết mình không phải người duy nhất thấy khó.`,
    goal: `Người xem phải muốn quay lại vào ngày mai. Đó là chỉ số duy nhất của thể loại này — không phải lượt xem, mà là quay lại.`,
    rules: `CÂU CHÀO KÝ HIỆU là thứ đầu tiên khán giả nghe, ở MỌI tập, nguyên văn không đổi. Nó phải nằm ngay cảnh một, trước mọi thứ khác.

Vì sao nó quan trọng hơn vẻ ngoài của nó: người lướt TikTok nhận ra một series bằng TAI trước khi nhận ra bằng mắt. Câu chào lặp lại biến mỗi tập rời rạc thành một chuỗi, tạo cảm giác nghi thức, và trở thành câu khán giả nhại lại dưới phần bình luận. Series không có câu chào riêng thì mỗi tập là một video lạ.

Câu chào tốt: ngắn dưới tám tiếng, có số ngày trong đó, dễ đọc to, và mang được sức căng của thử thách. "Ngày 7, tôi vẫn chưa bỏ cuộc" mạnh hơn "Xin chào các bạn" vì nó vừa chào vừa nhắc rằng có thể có ngày bỏ cuộc.

Con số ngày là hook: nó là một lời cam kết công khai, và người ta theo dõi để xem bạn có bỏ cuộc không.

MỘT bài học mỗi tập. Nói kỹ một điều hơn là chạm vào ba điều.

Nói cả chỗ làm sai. Nhật ký toàn thắng lợi không ai tin và không ai theo — chỗ vấp mới là chỗ người xem thấy mình trong đó.

Kết bằng CÂU NHỬ cho tập sau, không phải lời chào. Đây là cơ chế giữ người xem duy nhất.

Xưng "tôi". Đây là nhật ký cá nhân, không phải quảng cáo — không dùng "chúng tôi", không dùng giọng thương hiệu.`,
    avoid: `"Hành trình", "bứt phá", "chinh phục", "bí quyết", "5 điều bạn cần biết", "không phải ai cũng biết". Sáo rỗng và ai cũng viết thế.

Đừng tổng kết chung chung. "Cải thiện nội dung" là rỗng — "viết lại hook ba lần, bản thứ ba giữ người xem gấp đôi" mới là nhật ký.`,
  },
];

export function getGenre(id: string): Genre | undefined {
  return GENRES.find((g) => g.id === id);
}

export function genresForKind(kind: SubjectKind): Genre[] {
  return GENRES.filter((g) => g.kinds.includes(kind));
}
