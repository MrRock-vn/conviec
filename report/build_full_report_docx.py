import os
from docx import Document
from docx.shared import Inches, Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

from build_ch2_ch3_docx import (
    set_cell_shading,
    set_cell_margins,
    add_chapter_title,
    add_h2,
    add_h3,
    add_para,
    add_bullets,
    add_figure,
    add_styled_table,
    build_chapter_2,
    build_chapter_3,
)

BASE_DIR = os.path.dirname(__file__)
OUT_FULL = os.path.join(BASE_DIR, 'BaoCao_HoanChinh_SecureCloudDrive.docx')


def configure_margins(section):
    section.top_margin = Cm(2.5)
    section.bottom_margin = Cm(2.5)
    section.left_margin = Cm(3.0)
    section.right_margin = Cm(2.0)


def set_section_page_numbers(section, start_at=1):
    section.footer.is_linked_to_previous = False
    sectPr = section._sectPr
    pgNumType = OxmlElement('w:pgNumType')
    pgNumType.set(qn('w:start'), str(start_at))
    sectPr.append(pgNumType)

    p = section.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run('SecureCloud Drive — Báo cáo đồ án An toàn thông tin   |   Trang ')
    r.font.name = 'Times New Roman'
    r.font.size = Pt(10)
    r.font.color.rgb = RGBColor(100, 116, 139)

    fld = OxmlElement('w:fldSimple')
    fld.set(qn('w:instr'), 'PAGE')
    p._p.append(fld)


def add_code_block(doc, title, code_text):
    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p_title.paragraph_format.space_before = Pt(6)
    p_title.paragraph_format.space_after = Pt(2)
    p_title.paragraph_format.keep_with_next = True
    rt = p_title.add_run(title)
    rt.bold = True
    rt.italic = True
    rt.font.name = 'Times New Roman'
    rt.font.size = Pt(11.5)
    rt.font.color.rgb = RGBColor(30, 58, 138)

    tbl = doc.add_table(rows=1, cols=1)
    tbl.style = 'Table Grid'
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.rows[0].cells[0]
    cell.width = Cm(16.0)
    set_cell_shading(cell, 'F1F5F9')
    set_cell_margins(cell, top=100, bottom=100, left=140, right=140)
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.line_spacing = 1.1
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run(code_text.strip())
    r.font.name = 'Consolas'
    r.font.size = Pt(9.0)
    r.font.color.rgb = RGBColor(15, 23, 42)
    doc.add_paragraph().paragraph_format.space_after = Pt(3)


def add_screenshot_placeholder(doc, fig_label, description):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.style = 'Table Grid'
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.rows[0].cells[0]
    cell.width = Cm(15.5)
    set_cell_shading(cell, 'F8FAFC')
    set_cell_margins(cell, top=220, bottom=220, left=180, right=180)
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(0)
    r1 = p.add_run(f'[ CHÈN ẢNH CHỤP MÀN HÌNH — {fig_label} ]\n')
    r1.bold = True
    r1.font.name = 'Times New Roman'
    r1.font.size = Pt(11.5)
    r1.font.color.rgb = RGBColor(26, 115, 232)
    r2 = p.add_run(description)
    r2.italic = True
    r2.font.name = 'Times New Roman'
    r2.font.size = Pt(11)
    r2.font.color.rgb = RGBColor(100, 116, 139)

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_before = Pt(3)
    p_cap.paragraph_format.space_after = Pt(10)
    rc = p_cap.add_run(f'{fig_label}: {description}')
    rc.italic = True
    rc.font.name = 'Times New Roman'
    rc.font.size = Pt(11.5)
    rc.font.color.rgb = RGBColor(51, 65, 85)


def build_front_matter(doc):
    # --- PAGE 1: COVER PAGE ---
    p_top = doc.add_paragraph()
    p_top.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_top.paragraph_format.space_before = Pt(6)
    p_top.paragraph_format.space_after = Pt(4)
    r = p_top.add_run('BỘ GIÁO DỤC VÀ ĐÀO TẠO\n[TÊN TRƯỜNG ĐẠI HỌC]\nKHOA CÔNG NGHỆ THÔNG TIN / AN TOÀN THÔNG TIN')
    r.bold = True
    r.font.name = 'Times New Roman'
    r.font.size = Pt(13.5)

    p_line = doc.add_paragraph('━━━━━━━━━━━━━━━━━━━━━')
    p_line.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_line.paragraph_format.space_after = Pt(36)

    p_type = doc.add_paragraph()
    p_type.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_type.paragraph_format.space_after = Pt(14)
    rt = p_type.add_run('BÁO CÁO ĐỒ ÁN MÔN HỌC\nAN TOÀN VÀ BẢO MẬT HỆ THỐNG THÔNG TIN')
    rt.bold = True
    rt.font.name = 'Times New Roman'
    rt.font.size = Pt(15)
    rt.font.color.rgb = RGBColor(30, 58, 138)

    # Framed title box
    tbl_title = doc.add_table(rows=1, cols=1)
    tbl_title.style = 'Table Grid'
    tbl_title.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = tbl_title.rows[0].cells[0]
    c.width = Cm(15.2)
    set_cell_shading(c, 'EFF6FF')
    set_cell_margins(c, top=220, bottom=220, left=180, right=180)
    pt = c.paragraphs[0]
    pt.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pt.paragraph_format.line_spacing = 1.3
    pt.paragraph_format.space_after = Pt(0)
    r_de = pt.add_run('ĐỀ TÀI:\n')
    r_de.bold = True
    r_de.font.name = 'Times New Roman'
    r_de.font.size = Pt(13)
    r_de.font.color.rgb = RGBColor(71, 85, 105)
    r_main = pt.add_run('XÂY DỰNG NỀN TẢNG LƯU TRỮ VÀ CHIA SẺ TẬP TIN ĐÁM MÂY AN TOÀN\n(SECURECLOUD DRIVE)')
    r_main.bold = True
    r_main.font.name = 'Times New Roman'
    r_main.font.size = Pt(16.5)
    r_main.font.color.rgb = RGBColor(15, 23, 42)

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(42)

    tbl_info = doc.add_table(rows=5, cols=2)
    tbl_info.alignment = WD_TABLE_ALIGNMENT.CENTER
    info_rows = [
        ('Giảng viên hướng dẫn:', '[Họ và tên Giảng viên]'),
        ('Sinh viên thực hiện:', '[Họ và tên Sinh viên]'),
        ('Mã số sinh viên:', '[MSSV]'),
        ('Lớp:', '[Tên lớp]'),
        ('Công nghệ triển khai:', 'Node.js, Express, MongoDB, React (Vite), Nginx HTTPS, Docker Compose'),
    ]
    for idx, (k, v) in enumerate(info_rows):
        row = tbl_info.rows[idx]
        row.cells[0].width = Cm(5.5)
        row.cells[1].width = Cm(9.5)
        p0 = row.cells[0].paragraphs[0]
        p0.alignment = WD_ALIGN_PARAGRAPH.LEFT
        rk = p0.add_run(k)
        rk.bold = True
        rk.font.name = 'Times New Roman'
        rk.font.size = Pt(13)
        p1 = row.cells[1].paragraphs[0]
        p1.alignment = WD_ALIGN_PARAGRAPH.LEFT
        rv = p1.add_run(v)
        rv.font.name = 'Times New Roman'
        rv.font.size = Pt(13)

    p_bot = doc.add_paragraph()
    p_bot.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_bot.paragraph_format.space_before = Pt(72)
    rb = p_bot.add_run('TP. HỒ CHÍ MINH — NĂM 2026')
    rb.bold = True
    rb.font.name = 'Times New Roman'
    rb.font.size = Pt(13)

    # --- PAGE 2: GRADING SHEET ---
    doc.add_page_break()
    p_g = doc.add_paragraph()
    p_g.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_g.paragraph_format.space_after = Pt(12)
    rg = p_g.add_run('PHIẾU NHẬN XÉT VÀ CHẤM ĐIỂM CỦA GIẢNG VIÊN')
    rg.bold = True
    rg.font.name = 'Times New Roman'
    rg.font.size = Pt(15)
    rg.font.color.rgb = RGBColor(30, 58, 138)

    add_styled_table(
        doc,
        'Bảng đánh giá đồ án môn học:',
        ['STT', 'Tiêu chí đánh giá', 'Điểm tối đa', 'Điểm đạt'],
        [
            ['1', 'Hình thức trình bày báo cáo, bố cục, sơ đồ, bảng biểu rõ ràng', '1.5', ''],
            ['2', 'Cơ sở lý thuyết an toàn thông tin (CIA, OWASP Top 10, mã hóa, xác thực)', '2.0', ''],
            ['3', 'Phân tích yêu cầu, mô hình đe dọa STRIDE, thiết kế kiến trúc & CSDL', '2.0', ''],
            ['4', 'Sản phẩm demo hoạt động ổn định, cài đặt đầy đủ các cơ chế bảo mật', '3.0', ''],
            ['5', 'Kiểm thử bảo mật (8 kịch bản tấn công), đánh giá kết quả & trả lời vấn đáp', '1.5', ''],
            ['TỔNG', 'Điểm tổng kết (Thang điểm 10)', '10.0', ''],
        ],
        col_widths=[1.4, 9.8, 2.4, 2.4]
    )

    p_nx = doc.add_paragraph()
    p_nx.paragraph_format.space_before = Pt(12)
    p_nx.add_run('Nhận xét của giảng viên:\n').bold = True
    for _ in range(5):
        p_nx.add_run('..................................................................................................................................................\n')

    p_sig = doc.add_paragraph()
    p_sig.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p_sig.paragraph_format.space_before = Pt(24)
    p_sig.add_run('Ngày ...... tháng ...... năm 2026\nGiảng viên hướng dẫn\n(Ký và ghi rõ họ tên)\n\n\n')

    # --- PAGE 3: TABLE OF CONTENTS ---
    doc.add_page_break()
    p_toc = doc.add_paragraph()
    p_toc.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_toc.paragraph_format.space_after = Pt(10)
    rtoc = p_toc.add_run('MỤC LỤC')
    rtoc.bold = True
    rtoc.font.name = 'Times New Roman'
    rtoc.font.size = Pt(15)
    rtoc.font.color.rgb = RGBColor(30, 58, 138)

    toc_entries = [
        ('MỞ ĐẦU', True),
        ('CHƯƠNG 1: TỔNG QUAN', True),
        ('   1.1. Bài toán lưu trữ và chia sẻ tập tin trực tuyến', False),
        ('   1.2. Khảo sát các nền tảng hiện có (Google Drive, Dropbox, OneDrive, Mega)', False),
        ('   1.3. Rủi ro bảo mật đặc thù của nền tảng lưu trữ đám mây', False),
        ('   1.4. Mục tiêu bảo mật (CIA) và mục tiêu chức năng', False),
        ('   1.5. Phạm vi và giới hạn của đề tài', False),
        ('CHƯƠNG 2: CƠ SỞ LÝ THUYẾT', True),
        ('   2.1. Ba yếu tố an toàn thông tin (CIA) và nguyên tắc Security by Design', False),
        ('   2.2. OWASP Top 10 và các lỗ hổng liên quan đến lưu trữ tập tin', False),
        ('   2.3. Xác thực: mật khẩu băm (bcrypt), JWT, Refresh Token và 2FA TOTP', False),
        ('   2.4. Kiểm soát truy cập: RBAC kết hợp ACL theo từng tập tin và nguy cơ IDOR', False),
        ('   2.5. Mã hóa: TLS khi truyền, AES-256-GCM khi lưu và quản lý khóa', False),
        ('   2.6. Bảo mật tải lên tập tin (Secure File Upload)', False),
        ('   2.7. Chống NoSQL Injection và Cross-Site Scripting (XSS)', False),
        ('   2.8. Chống CSRF, cấu hình CORS và Security Headers (Helmet, CSP)', False),
        ('   2.9. Rate Limiting, chống Brute-force và giảm thiểu DDoS', False),
        ('   2.10. Ghi nhật ký (Audit Log), giám sát và sao lưu, khôi phục', False),
        ('   2.11. Container hóa với Docker và nguyên tắc Defense in Depth', False),
        ('CHƯƠNG 3: PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG', True),
        ('   3.1. Yêu cầu chức năng và yêu cầu phi chức năng', False),
        ('   3.2. Mô hình đe dọa STRIDE theo từng luồng nghiệp vụ', False),
        ('   3.3. Kiến trúc tổng thể hệ thống', False),
        ('   3.4. Biểu đồ Use Case', False),
        ('   3.5. Thiết kế cơ sở dữ liệu (MongoDB)', False),
        ('   3.6. Biểu đồ tuần tự các luồng nghiệp vụ trọng tâm', False),
        ('   3.7. Thiết kế API và ma trận phân quyền', False),
        ('CHƯƠNG 4: TRIỂN KHAI VÀ KẾT QUẢ', True),
        ('   4.1. Môi trường và công nghệ sử dụng', False),
        ('   4.2. Cấu trúc dự án và triển khai bằng Docker Compose', False),
        ('   4.3. Cấu hình hạ tầng: HTTPS, UFW, Nginx và Security Headers', False),
        ('   4.4. Cài đặt các cơ chế bảo mật chính', False),
        ('   4.5. Giao diện sản phẩm demo', False),
        ('   4.6. Kiểm thử bảo mật: các ca thử tấn công và kết quả', False),
        ('   4.7. Đánh giá kết quả đạt được và hạn chế', False),
        ('KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN', True),
        ('TÀI LIỆU THAM KHẢO', True),
    ]
    for label, is_bold in toc_entries:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 1.15
        r = p.add_run(label)
        r.bold = is_bold
        r.font.name = 'Times New Roman'
        r.font.size = Pt(11.5)

    # --- PAGE 4: LIST OF FIGURES & TABLES ---
    doc.add_page_break()
    p_lf = doc.add_paragraph()
    p_lf.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_lf.paragraph_format.space_after = Pt(8)
    rlf = p_lf.add_run('DANH MỤC HÌNH VẼ')
    rlf.bold = True
    rlf.font.name = 'Times New Roman'
    rlf.font.size = Pt(14)
    rlf.font.color.rgb = RGBColor(30, 58, 138)

    figs = [
        'Hình 2.1: Sơ đồ mô hình Phòng thủ theo chiều sâu (Defense in Depth) của SecureCloud Drive',
        'Hình 2.2: Luồng xác thực JWT Access Token và cơ chế Refresh Token Rotation',
        'Hình 3.1: Kiến trúc tổng thể hệ thống SecureCloud Drive trên nền tảng Docker Compose',
        'Hình 3.2: Biểu đồ Use Case tổng quát của hệ thống SecureCloud Drive',
        'Hình 3.3: Sơ đồ thực thể liên kết (ERD) của 5 collection trong MongoDB',
        'Hình 3.4: Biểu đồ tuần tự luồng đăng nhập có xác thực 2FA TOTP',
        'Hình 3.5: Biểu đồ tuần tự luồng tải lên và mã hóa tập tin AES-256-GCM',
        'Hình 3.6: Biểu đồ tuần tự luồng tạo và truy cập liên kết chia sẻ công khai',
        'Hình 4.1: Trạng thái 4 container đang hoạt động trong Docker Desktop / Docker Compose',
        'Hình 4.2: Chứng chỉ SSL/TLS tự ký và Security Headers phản hồi từ Nginx HTTPS',
        'Hình 4.3: Giao diện đăng nhập và màn hình xác thực 2FA TOTP (QR Code)',
        'Hình 4.4: Giao diện quản lý tập tin (Drive của tôi) hiển thị nhãn mã hóa AES-256-GCM',
        'Hình 4.5: Giao diện chia sẻ nội bộ (Viewer/Editor) và tạo Link công khai có mật khẩu',
        'Hình 4.6: Giao diện trang Quản trị (Admin) — Quản lý người dùng, dung lượng và Audit Log',
        'Hình 4.7: Kết quả chạy script kiểm thử bảo mật tự động (8/8 ca tấn công PASS)',
        'Hình 4.8: Nhật ký Audit Log ghi nhận các sự kiện tấn công bị chặn (trạng thái BLOCKED)',
    ]
    for f in figs:
        p = doc.add_paragraph(f)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 1.15
        p.runs[0].font.size = Pt(11)

    p_lt = doc.add_paragraph()
    p_lt.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_lt.paragraph_format.space_before = Pt(14)
    p_lt.paragraph_format.space_after = Pt(8)
    rlt = p_lt.add_run('DANH MỤC BẢNG BIỂU')
    rlt.bold = True
    rlt.font.name = 'Times New Roman'
    rlt.font.size = Pt(14)
    rlt.font.color.rgb = RGBColor(30, 58, 138)

    tables = [
        'Bảng B1.1: So sánh tính năng bảo mật của các nền tảng lưu trữ đám mây phổ biến',
        'Bảng B1.2: Phân tích các rủi ro bảo mật đặc thù, tác động và mức độ nghiêm trọng',
        'Bảng B2.1: Ánh xạ OWASP Top 10 (2021) với các biện pháp bảo mật áp dụng trong SecureCloud Drive',
        'Bảng B2.2: So sánh các thuật toán mã hóa đối xứng phổ biến cho lưu trữ tập tin',
        'Bảng B3.1: Danh sách yêu cầu chức năng của hệ thống SecureCloud Drive',
        'Bảng B3.2: Phân tích mô hình đe dọa STRIDE cho các luồng nghiệp vụ chính',
        'Bảng B3.3: Danh sách các API chính của hệ thống SecureCloud Drive',
        'Bảng B3.4: Ma trận phân quyền truy cập (Admin, Owner, Editor, Viewer, Khách)',
        'Bảng B4.1: Tổng hợp môi trường và công nghệ triển khai hệ thống',
        'Bảng B4.2: Kịch bản và kết quả kiểm thử bảo mật (8 ca tấn công trọng tâm)',
    ]
    for t in tables:
        p = doc.add_paragraph(t)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 1.15
        p.runs[0].font.size = Pt(11)


def build_introduction(doc):
    add_chapter_title(doc, '', 'MỞ ĐẦU', page_break=False)

    add_h2(doc, '1. Bối cảnh lưu trữ đám mây và các vụ lộ lọt dữ liệu')
    add_para(
        doc,
        'Trong kỷ nguyên chuyển đổi số, nhu cầu lưu trữ, đồng bộ và chia sẻ tập tin trực tuyến giữa các cá nhân và doanh nghiệp '
        'tăng trưởng mạnh mẽ. Các nền tảng lưu trữ đám mây giúp người dùng truy cập tài liệu mọi lúc, mọi nơi và cộng tác linh '
        'hoạt. Tuy nhiên, song hành với sự tiện lợi đó là sự gia tăng nhanh chóng của các sự cố rò rỉ dữ liệu nghiêm trọng trên '
        'toàn cầu: hàng triệu tài liệu nội bộ bị lộ do cấu hình sai liên kết chia sẻ công khai, tài khoản bị chiếm đoạt do thiếu '
        'xác thực đa yếu tố (2FA), máy chủ bị xâm nhập thông qua chức năng tải lên tệp độc hại (malicious file upload), hay dữ '
        'liệu nhạy cảm bị đọc trộm khi lưu trữ dưới dạng bản rõ (plaintext) trên ổ đĩa.'
    )

    add_h2(doc, '2. Lý do chọn đề tài, đối tượng và phạm vi nghiên cứu')
    add_para(
        doc,
        'Xuất phát từ thực tiễn đó, đề tài "Xây dựng nền tảng Lưu trữ và Chia sẻ Tập tin Đám mây An toàn (SecureCloud Drive)" '
        'được lựa chọn nhằm nghiên cứu một cách bài bản các lỗ hổng bảo mật đặc thù của ứng dụng lưu trữ tệp, đồng thời hiện thực '
        'hóa các cơ chế phòng thủ theo chiều sâu từ tầng hạ tầng (Docker, Nginx HTTPS) đến tầng ứng dụng (JWT + 2FA, RBAC/ACL, '
        'kiểm tra Magic Bytes, chống NoSQL Injection/XSS/IDOR) và tầng dữ liệu (mã hóa phong bì AES-256-GCM).'
    )
    add_para(
        doc,
        'Đối tượng nghiên cứu của đề tài là quy trình thiết kế, cài đặt và kiểm thử bảo mật cho một ứng dụng web lưu trữ và chia '
        'sẻ tập tin xây dựng trên ngăn xếp Node.js, Express, MongoDB và React. Phạm vi tập trung vào môi trường triển khai nội bộ '
        'bằng Docker Compose với chứng chỉ HTTPS tự ký và kiểm chứng thực nghiệm bằng bộ kịch bản tấn công mẫu.'
    )

    add_h2(doc, '3. Phương pháp thực hiện và bố cục báo cáo')
    add_para(
        doc,
        'Đề tài kết hợp giữa nghiên cứu lý thuyết (OWASP Top 10, chuẩn NIST, RFC 6238, RFC 7519, mô hình đe dọa STRIDE) với thực '
        'nghiệm xây dựng sản phẩm mẫu và kiểm thử hộp đen/hộp xám. Bố cục báo cáo gồm 4 chương chính: Chương 1 trình bày tổng '
        'quan bài toán và khảo sát các nền tảng hiện có; Chương 2 hệ thống hóa cơ sở lý thuyết an toàn thông tin; Chương 3 phân '
        'tích yêu cầu, mô hình hóa đe dọa và thiết kế hệ thống; Chương 4 trình bày quá trình triển khai, mã nguồn bảo mật và kết '
        'quả kiểm thử thực nghiệm; cuối cùng là Kết luận, hướng phát triển và Tài liệu tham khảo.'
    )


def build_chapter_1(doc):
    add_chapter_title(doc, 'CHƯƠNG 1', 'Tổng quan', page_break=True)

    add_h2(doc, '1.1. Bài toán lưu trữ và chia sẻ tập tin trực tuyến')
    add_para(
        doc,
        'Lưu trữ và chia sẻ tập tin trực tuyến giải quyết bài toán quản lý dữ liệu tập trung trên máy chủ thay vì phụ thuộc vào '
        'thiết bị lưu trữ vật lý cục bộ (USB, ổ cứng rời). Người dùng có thể tải tập tin lên, phân loại theo cấu trúc cây thư '
        'mục, xem trước nhanh nội dung (ảnh, tài liệu PDF), khôi phục dữ liệu xóa nhầm qua thùng rác và chia sẻ cho đồng nghiệp '
        'hoặc đối tác bên ngoài thông qua quyền truy cập chi tiết hoặc đường dẫn liên kết có kiểm soát.'
    )
    add_para(
        doc,
        'Khác với các ứng dụng web quản lý văn bản thông thường, hệ thống lưu trữ đám mây phải trực tiếp tiếp nhận, xử lý, lưu '
        'trữ và phát lại các tập tin nhị phân do người dùng tải lên. Điều này khiến bài toán trở nên phức tạp về mặt an toàn thông '
        'tin: hệ thống phải vừa đảm bảo tính tiện dụng khi chia sẻ, vừa ngăn chặn rò rỉ dữ liệu giữa các người dùng và phòng ngừa '
        'kẻ tấn công lợi dụng luồng tải lên để phát tán mã độc hoặc chiếm quyền điều khiển máy chủ.'
    )

    add_h2(doc, '1.2. Khảo sát các nền tảng hiện có')
    add_para(
        doc,
        'Hiện nay trên thị trường có nhiều dịch vụ lưu trữ đám mây phổ biến như Google Drive, Dropbox, Microsoft OneDrive và Mega. '
        'Mỗi nền tảng có định hướng thiết kế bảo mật riêng, cân bằng giữa khả năng cộng tác trực tuyến và mức độ riêng tư của dữ '
        'liệu. Bảng B1.1 so sánh các đặc điểm bảo mật cốt lõi của 4 nền tảng tiêu biểu cùng với định hướng thiết kế của hệ thống '
        'mô phỏng SecureCloud Drive.'
    )

    add_styled_table(
        doc,
        'Bảng B1.1: So sánh tính năng bảo mật của các nền tảng lưu trữ đám mây phổ biến',
        ['Tiêu chí bảo mật', 'Google Drive', 'Dropbox', 'OneDrive', 'Mega', 'SecureCloud Drive (Demo)'],
        [
            ['Mã hóa khi truyền', 'TLS 1.3', 'TLS 1.2/1.3', 'TLS 1.2/1.3', 'TLS 1.3', 'TLS 1.2/1.3 (Nginx HTTPS)'],
            ['Mã hóa khi lưu', 'AES-256 (phía server)', 'AES-256 (phía server)', 'AES-256 (phía server)', 'AES-128/256 E2EE (Zero-Knowledge)', 'AES-256-GCM Envelope Encryption'],
            ['Xác thực 2FA', 'Có (TOTP, SMS, Passkey)', 'Có (TOTP, Security Key)', 'Có (Authenticator)', 'Có (TOTP)', 'Có (2FA TOTP + QR Code)'],
            ['Chia sẻ nội bộ', 'Viewer / Commenter / Editor', 'View / Edit', 'View / Edit', 'Read / Full Access', 'Viewer / Editor (ACL)'],
            ['Link công khai bảo vệ', 'Hạn dùng (bản trả phí)', 'Mật khẩu, hạn dùng (trả phí)', 'Mật khẩu, hạn dùng', 'Khóa giải mã trong URL', 'Mật khẩu, hạn dùng, giới hạn lượt tải'],
            ['Nhật ký Audit Log', 'Có (Workspace Admin)', 'Có (Business)', 'Có (Microsoft Purview)', 'Cơ bản', 'Có (Admin Dashboard + lọc BLOCKED)'],
        ],
        col_widths=[2.9, 2.5, 2.5, 2.5, 2.7, 2.9]
    )

    add_h2(doc, '1.3. Rủi ro bảo mật đặc thù của nền tảng lưu trữ đám mây')
    add_para(
        doc,
        'Qua khảo sát các sự cố thực tế và đặc thù nghiệp vụ lưu trữ tập tin, đề tài tổng hợp 6 nhóm rủi ro bảo mật trọng yếu cần '
        'được xử lý triệt để trong quá trình thiết kế và triển khai. Bảng B1.2 phân tích chi tiết từng rủi ro, tác động và mức '
        'độ nghiêm trọng tương ứng.'
    )

    add_styled_table(
        doc,
        'Bảng B1.2: Phân tích các rủi ro bảo mật đặc thù, tác động và mức độ nghiêm trọng',
        ['Nhóm rủi ro', 'Mô tả nguy cơ', 'Tác động', 'Mức độ'],
        [
            ['Lộ link chia sẻ công khai', 'Đường dẫn công khai bị phát tán ngoài ý muốn, không đặt mật khẩu hoặc tồn tại vĩnh viễn.', 'Lộ lọt tài liệu nhạy cảm ra bên ngoài không kiểm soát được.', 'Cao'],
            ['Upload tập tin mã độc', 'Kẻ tấn công đổi đuôi .exe/.sh thành .jpg/.pdf hoặc chèn Path Traversal (../../) để ghi đè tệp.', 'Phát tán mã độc cho người tải xuống hoặc chiếm quyền máy chủ (RCE).', 'Rất cao'],
            ['Truy cập tập tin trái quyền (IDOR)', 'Người dùng A thay đổi tham số fileId trên API để tải, xem hoặc xóa tập tin của người dùng B.', 'Vi phạm nghiêm trọng tính bí mật và toàn vẹn dữ liệu người dùng.', 'Rất cao'],
            ['Tấn công chiếm đoạt tài khoản', 'Tấn công brute-force mật khẩu, NoSQL Injection ở form đăng nhập, hoặc đánh cắp/giả mạo JWT.', 'Kẻ xấu toàn quyền truy cập, xóa hoặc đánh cắp toàn bộ Drive nạn nhân.', 'Rất cao'],
            ['Rò rỉ dữ liệu lưu trữ vật lý', 'Ổ đĩa máy chủ hoặc bản sao lưu bị truy cập trái phép khi tập tin lưu dạng bản rõ (plaintext).', 'Lộ toàn bộ nội dung tập tin của mọi người dùng trong hệ thống.', 'Cao'],
            ['Cạn kiệt tài nguyên & Mất dữ liệu', 'Tải lên hàng loạt tập tin lớn hoặc gửi yêu cầu liên tục gây đầy đĩa, gián đoạn dịch vụ.', 'Hệ thống ngừng hoạt động (mất tính sẵn sàng), ảnh hưởng người dùng hợp lệ.', 'Trung bình'],
        ],
        col_widths=[3.2, 5.4, 5.2, 2.2]
    )

    add_h2(doc, '1.4. Mục tiêu bảo mật (CIA) và mục tiêu chức năng')
    add_para(
        doc,
        'Về mặt bảo mật, hệ thống hướng tới đảm bảo đồng thời ba trụ cột CIA: bảo vệ bí mật dữ liệu bằng HTTPS/TLS và mã hóa '
        'AES-256-GCM khi lưu trữ kết hợp kiểm soát truy cập RBAC+ACL; bảo vệ toàn vẹn bằng AuthTag của GCM, kiểm tra Magic Bytes, '
        'chống Path Traversal và ghi nhận Audit Log; đảm bảo tính sẵn sàng nhờ Rate Limiting, giới hạn dung lượng (Quota) và kiến '
        'trúc container hóa Docker Compose.'
    )
    add_para(
        doc,
        'Về mặt chức năng, sản phẩm demo hoàn thiện trọn vẹn các nghiệp vụ cốt lõi: đăng ký, đăng nhập, bật/tắt 2FA TOTP; tải lên, '
        'tải xuống, xem trước ảnh và PDF, quản lý thư mục, đổi tên, thùng rác; chia sẻ nội bộ theo quyền Viewer/Editor; tạo link '
        'công khai có mật khẩu, hạn sử dụng và giới hạn lượt tải; trang quản trị Admin giám sát người dùng, dung lượng và Audit Log.'
    )

    add_h2(doc, '1.5. Phạm vi và giới hạn của đề tài')
    add_para(
        doc,
        'Để phù hợp với thời lượng môn học và đảm bảo độ sâu về mặt kỹ thuật bảo mật, sản phẩm demo tập trung vào mô hình triển '
        'khai một nút máy chủ (single-node Docker Compose) sử dụng ổ đĩa trong Docker Volume để lưu trữ bản mã tập tin và chứng '
        'chỉ HTTPS tự ký phục vụ kiểm thử nội bộ. Các tính năng mở rộng ở quy mô doanh nghiệp như mã hóa đầu cuối phía trình duyệt '
        '(End-to-End Encryption), tích hợp máy chủ quét virus ClamAV thời gian thực, đồng bộ đa thiết bị hay kho lưu trữ phân tán '
        'S3/MinIO được định hướng phát triển ở giai đoạn tiếp theo.'
    )


def build_chapter_4(doc):
    add_chapter_title(doc, 'CHƯƠNG 4', 'Triển khai và kết quả', page_break=True)

    # 4.1
    add_h2(doc, '4.1. Môi trường và công nghệ sử dụng')
    add_para(
        doc,
        'Hệ thống SecureCloud Drive được phát triển và kiểm thử trên môi trường Windows kết hợp Docker Desktop (chạy các container '
        'Linux Alpine nhẹ và bảo mật). Bảng B4.1 tổng hợp chi tiết các thành phần công nghệ và thư viện được sử dụng trong sản phẩm.'
    )

    add_styled_table(
        doc,
        'Bảng B4.1: Tổng hợp môi trường và công nghệ triển khai hệ thống SecureCloud Drive',
        ['Thành phần', 'Công nghệ / Thư viện', 'Vai trò trong hệ thống'],
        [
            ['Backend API', 'Node.js 20, Express 4.21', 'Xây dựng RESTful API, xử lý nghiệp vụ và chuỗi middleware bảo mật'],
            ['Cơ sở dữ liệu', 'MongoDB 7, Mongoose 8.9', 'Lưu trữ 5 collection (users, files, shares, shareLinks, auditLogs)'],
            ['Mã hóa & Lưu trữ', 'Node.js crypto (AES-256-GCM), Docker Volume', 'Mã hóa phong bì (Envelope Encryption) và lưu tệp bản mã <uuid>.enc'],
            ['Xác thực mạnh', 'bcryptjs, jsonwebtoken, otplib, qrcode, cookie-parser', 'Băm mật khẩu (cost 12), JWT + Refresh cookie httpOnly, 2FA TOTP'],
            ['Bảo mật ứng dụng', 'helmet, cors, express-rate-limit, multer + Magic Bytes', 'CSP/HSTS headers, chống brute-force 429, chống NoSQLi/XSS/IDOR/Traversal'],
            ['Frontend SPA', 'React 18, Vite 6, Axios, Lucide Icons', 'Giao diện người dùng tương tự Google Drive, tự động refresh JWT'],
            ['Hạ tầng & Proxy', 'Docker Compose, Nginx 1.27 Alpine (OpenSSL)', 'Đóng gói 4 container, HTTPS TLS 1.2/1.3, cô lập mạng nội bộ'],
            ['Kiểm thử bảo mật', 'Script tự động (security-test.js), npm audit, Postman', 'Thực thi tự động 8 ca tấn công mẫu và kiểm tra lỗ hổng thư viện'],
        ],
        col_widths=[3.2, 5.2, 7.6]
    )

    # 4.2
    add_h2(doc, '4.2. Cấu trúc dự án và triển khai bằng Docker Compose')
    add_para(
        doc,
        'Mã nguồn dự án được tổ chức rõ ràng theo mô hình tách biệt giữa backend, frontend, cấu hình reverse proxy nginx và bộ '
        'kịch bản kiểm thử bảo mật scripts: thư mục backend/src chia thành các lớp config, models, utils, middleware, controllers, '
        'routes; thư mục frontend/src gồm api, context, components và pages. Toàn bộ 4 dịch vụ được điều phối bởi tệp '
        'docker-compose.yml với cơ chế kiểm tra sức khỏe (healthcheck) cho MongoDB trước khi khởi chạy API.'
    )

    add_code_block(
        doc,
        'Đoạn mã 4.1: Cấu hình triển khai 4 container trong docker-compose.yml',
        """services:
  mongo:
    image: mongo:7
    volumes: [mongo_data:/data/db]
    networks: [securecloud-net]
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
  api:
    build: ./backend
    depends_on:
      mongo: { condition: service_healthy }
    environment:
      NODE_ENV: production
      MONGO_URI: mongodb://mongo:27017/securecloud_drive
      MASTER_ENCRYPTION_KEY: ${MASTER_ENCRYPTION_KEY}
      UPLOAD_DIR: /app/storage
    volumes: [encrypted_storage:/app/storage]
    networks: [securecloud-net]
  web:
    build: ./frontend
    networks: [securecloud-net]
  nginx:
    build: ./nginx
    ports: ["80:80", "443:443"]
    networks: [securecloud-net]"""
    )

    add_screenshot_placeholder(
        doc,
        'Hình 4.1',
        'Trạng thái 4 container (mongo, api, web, nginx) đang chạy ổn định trên Docker Desktop'
    )

    # 4.3
    add_h2(doc, '4.3. Cấu hình hạ tầng: HTTPS, UFW, Nginx và Security Headers')
    add_para(
        doc,
        'Tại tầng biên mạng, Nginx được cấu hình tự động chuyển hướng toàn bộ truy cập HTTP (cổng 80) sang HTTPS (cổng 443) với '
        'chứng chỉ RSA 2048-bit tự ký và chỉ cho phép các giao thức an toàn TLSv1.2, TLSv1.3. Đồng thời, server_tokens được tắt '
        'để ẩn phiên bản Nginx, giới hạn kích thước body tải lên là 30 MB và bổ sung các tiêu đề bảo mật quan trọng như HSTS, '
        'X-Frame-Options, X-Content-Type-Options, Referrer-Policy và Permissions-Policy. Trong môi trường máy chủ Linux thực tế, '
        'tường lửa UFW chỉ mở hai cổng 80/443 (ufw allow 80,443/tcp) và chặn toàn bộ kết nối ngoài tới cổng 5000, 27017.'
    )

    add_code_block(
        doc,
        'Đoạn mã 4.2: Cấu hình HTTPS và Security Headers trong nginx/nginx.conf',
        """server {
    listen 80;
    return 301 https://$host$request_uri;
}
server {
    listen 443 ssl;
    ssl_certificate     /etc/nginx/certs/server.crt;
    ssl_certificate_key /etc/nginx/certs/server.key;
    ssl_protocols       TLSv1.2 TLSv1.3;
    server_tokens off;
    client_max_body_size 30m;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    location /api/ { proxy_pass http://api:5000/api/; }
    location /     { proxy_pass http://web:80/; }
}"""
    )

    add_screenshot_placeholder(
        doc,
        'Hình 4.2',
        'Thông tin chứng chỉ TLS tự ký (O=SecureCloudDrive, CN=localhost) và Security Headers trong DevTools'
    )

    # 4.4
    add_h2(doc, '4.4. Cài đặt các cơ chế bảo mật chính')
    add_para(
        doc,
        'Phần này trình bày các đoạn mã cốt lõi hiện thực hóa những cơ chế phòng thủ đã thiết kế ở Chương 2 và Chương 3, bao gồm '
        'mã hóa phong bì AES-256-GCM, kiểm tra Magic Bytes chống tải lên mã độc, bộ lọc NoSQL Injection và Rate Limiting, xác '
        'thực 2FA TOTP và kiểm soát truy cập ACL chống IDOR.'
    )

    add_h3(doc, '4.4.1. Mã hóa tập tin AES-256-GCM (Envelope Encryption)')
    add_code_block(
        doc,
        'Đoạn mã 4.3: Hàm encryptAndSaveFile() trong backend/src/utils/crypto.js',
        """async function encryptAndSaveFile(plainBuffer) {
  const dek = crypto.randomBytes(32); // DEK 256-bit riêng cho từng file
  const fileIv = crypto.randomBytes(12);
  const fileCipher = crypto.createCipheriv('aes-256-gcm', dek, fileIv);
  const encryptedContent = Buffer.concat([fileCipher.update(plainBuffer), fileCipher.final()]);
  const fileAuthTag = fileCipher.getAuthTag();

  // Bọc DEK bằng Master KEK
  const dekIv = crypto.randomBytes(12);
  const dekCipher = crypto.createCipheriv('aes-256-gcm', env.masterEncryptionKey, dekIv);
  const encryptedDek = Buffer.concat([dekCipher.update(dek), dekCipher.final()]);

  const storageKey = `${crypto.randomUUID()}.enc`;
  await fs.writeFile(path.join(env.uploadDir, storageKey), encryptedContent);
  return { storageKey, encryption: { iv: fileIv.toString('hex'), authTag: fileAuthTag.toString('hex'),
           encryptedDek: encryptedDek.toString('hex'), dekIv: dekIv.toString('hex'),
           dekAuthTag: dekCipher.getAuthTag().toString('hex') } };
}"""
    )

    add_h3(doc, '4.4.2. Kiểm tra Magic Bytes và chống Path Traversal khi tải lên')
    add_code_block(
        doc,
        'Đoạn mã 4.4: Kiểm tra chữ ký nhị phân và đường dẫn trong backend/src/utils/magicBytes.js',
        """function validateUploadedFile(originalName, buffer) {
  if (containsPathTraversal(originalName)) {
    return { valid: false, code: 'PATH_TRAVERSAL', reason: 'Path Traversal bị chặn.' };
  }
  const ext = path.extname(originalName).toLowerCase();
  const rule = ALLOWED_TYPES[ext];
  if (!rule) return { valid: false, code: 'DISALLOWED_EXTENSION', reason: 'Định dạng không cho phép.' };

  for (const danger of DANGEROUS_SIGNATURES) { // MZ (EXE), ELF, Mach-O, #!
    if (matchesSignature(buffer, danger.bytes)) {
      return { valid: false, code: 'MALICIOUS_MAGIC_BYTES', reason: `Phát hiện ${danger.name}` };
    }
  }
  const matched = rule.isText ? isLikelyPlainText(buffer)
    : rule.signatures.some((sig) => matchesSignature(buffer, sig));
  if (!matched) return { valid: false, code: 'MAGIC_BYTES_MISMATCH', reason: 'Sai Magic Bytes.' };
  return { valid: true, extension: ext, mimeType: rule.mime };
}"""
    )

    add_h3(doc, '4.4.3. Chặn NoSQL Injection (400) và Rate Limiting chống Brute-force (429)')
    add_code_block(
        doc,
        'Đoạn mã 4.5: Middleware noSqlInjectionGuard và loginLimiter trong backend/src/middleware/security.js',
        """const loginLimiter = rateLimit({
  windowMs: env.loginRateLimitWindowMs, // 60 giây
  max: env.loginRateLimitMax,           // tối đa 5 lần/IP
  handler: async (req, res) => {
    await logAudit(req, { action: 'LOGIN_RATE_LIMITED', resourceType: 'security', status: 'blocked' });
    res.status(429).json({ error: 'Quá nhiều lần đăng nhập thất bại (429 Too Many Requests).' });
  },
});

async function noSqlInjectionGuard(req, res, next) {
  for (const src of [req.body, req.query, req.params]) {
    const offendingKey = findNoSqlInjection(src); // Quét đệ quy khóa bắt đầu bằng "$" hoặc "."
    if (offendingKey) {
      await logAudit(req, { action: 'NOSQL_INJECTION_BLOCKED', resourceType: 'security', status: 'blocked' });
      return res.status(400).json({ error: 'NoSQL Injection đã bị chặn.' });
    }
  }
  next();
}"""
    )

    add_h3(doc, '4.4.4. Xác thực 2FA TOTP và kiểm soát truy cập ACL chống IDOR (403)')
    add_code_block(
        doc,
        'Đoạn mã 4.6: Xác minh 2FA TOTP (authController.js) và kiểm tra quyền sở hữu/ACL (fileController.js)',
        """// Xác minh mã TOTP 6 chữ số khi đăng nhập 2FA
const isValid = authenticator.check(code.trim(), user.twoFactorSecret);
if (!isValid) {
  await logAudit(req, { user, action: 'TWO_FACTOR_FAILED', resourceType: 'auth', status: 'failure' });
  return res.status(401).json({ error: 'Mã xác thực 2FA không chính xác.' });
}

// Kiểm tra ACL chống IDOR trước khi giải mã và trả tập tin
const access = await resolveAccess(file, req.user._id); // 'owner' | 'editor' | 'viewer' | null
if (!access) {
  await logAudit(req, { action: 'IDOR_ACCESS_BLOCKED', resourceType: 'security', status: 'blocked' });
  return res.status(403).json({ error: 'Bạn không có quyền truy cập tập tin này (403 Forbidden).' });
}"""
    )

    # 4.5
    add_h2(doc, '4.5. Giao diện sản phẩm demo')
    add_para(
        doc,
        'Giao diện người dùng được thiết kế hiện đại, trực quan theo phong cách Google Drive với bố cục thanh điều hướng bên trái '
        '(Drive của tôi, Được chia sẻ với tôi, Thùng rác, Quản trị & Audit Log và thanh tiến trình dung lượng) kết hợp bảng danh '
        'sách tập tin hiển thị trực tiếp trạng thái mã hóa AES-256-GCM và nút bật/tắt 2FA. Dưới đây là các màn hình chức năng '
        'chính của hệ thống.'
    )

    add_screenshot_placeholder(doc, 'Hình 4.3', 'Giao diện đăng nhập và cửa sổ thiết lập bảo mật 2 lớp (2FA TOTP QR Code)')
    add_screenshot_placeholder(doc, 'Hình 4.4', 'Giao diện Drive của tôi hiển thị tập tin mã hóa AES-256-GCM và xem trước ảnh/PDF')
    add_screenshot_placeholder(doc, 'Hình 4.5', 'Giao diện chia sẻ nội bộ (Viewer/Editor) và tạo Link chia sẻ công khai có mật khẩu')
    add_screenshot_placeholder(doc, 'Hình 4.6', 'Giao diện trang Quản trị (Admin) — Thống kê người dùng, dung lượng và Audit Log')

    # 4.6
    add_h2(doc, '4.6. Kiểm thử bảo mật: các ca thử tấn công và kết quả')
    add_para(
        doc,
        'Để kiểm chứng hiệu quả thực tế của các biện pháp phòng thủ, nhóm phát triển xây dựng bộ kịch bản tấn công tự động '
        'scripts/security-test.js chạy trực tiếp qua giao thức HTTPS (https://localhost/api) kiểm thử đồng thời 8 lỗ hổng trọng '
        'tâm, kết hợp chạy lệnh npm audit rà soát lỗ hổng thư viện phụ thuộc (Backend đạt 0 lỗ hổng đã biết). Kết quả thực '
        'nghiệm chi tiết được tổng hợp tại Bảng B4.2.'
    )

    add_styled_table(
        doc,
        'Bảng B4.2: Kịch bản và kết quả kiểm thử bảo mật (8 ca tấn công trọng tâm)',
        ['STT', 'Tên ca kiểm thử', 'Thao tác tấn công thực hiện', 'Kết quả mong đợi', 'Kết quả thực tế', 'Đánh giá'],
        [
            ['1', 'NoSQL Injection', 'Gửi {"email":{"$ne":null},"password":{"$ne":null}} tới /api/auth/login', 'HTTP 400, bị chặn', 'HTTP 400 + Ghi log NOSQL_INJECTION_BLOCKED', 'ĐẠT'],
            ['2', 'XSS trong tên file', 'Đổi tên file thành <script>alert("xss")</script>report.txt', 'Thẻ <script> bị làm sạch', 'HTTP 200, tên lưu DB chỉ còn "report.txt"', 'ĐẠT'],
            ['3', 'IDOR truy cập trái quyền', 'User A (Alice) dùng JWT của mình gọi tải file ID của User B (Bob)', 'HTTP 403 Forbidden', 'HTTP 403 + Ghi log IDOR_ACCESS_BLOCKED', 'ĐẠT'],
            ['4', 'Upload mã độc giả mạo', 'Tạo file có header Windows EXE (4D 5A) nhưng đổi đuôi thành .jpg', 'HTTP 400, từ chối (Magic Bytes)', 'HTTP 400 (MALICIOUS_MAGIC_BYTES) + AuditLog', 'ĐẠT'],
            ['5', 'Path Traversal', 'Gửi tên file upload là "../../etc/passwd"', 'HTTP 400, bị từ chối', 'HTTP 400 (PATH_TRAVERSAL) + AuditLog', 'ĐẠT'],
            ['6', 'Brute-force đăng nhập', 'Gửi liên tiếp 8 yêu cầu đăng nhập sai mật khẩu trong < 1 phút', 'HTTP 429 Too Many Requests', 'Chặn từ lần thứ 6 với HTTP 429 + AuditLog', 'ĐẠT'],
            ['7', 'Link quá hạn / quá lượt', 'Tạo link giới hạn maxDownloads=1, tải lần 1 rồi tiếp tục tải lần 2', 'Từ chối tải lần 2', 'Lần 1: HTTP 200; Lần 2: HTTP 410 Gone', 'ĐẠT'],
            ['8', 'Giả mạo payload JWT', 'Giải mã Base64 payload JWT của User, sửa role:"admin" rồi gửi lên API', 'HTTP 401 Unauthorized', 'HTTP 401 + Ghi log JWT_VERIFICATION_FAILED', 'ĐẠT'],
        ],
        col_widths=[1.0, 2.7, 4.3, 2.8, 3.7, 1.5]
    )

    add_screenshot_placeholder(doc, 'Hình 4.7', 'Kết quả chạy script security-test.js trong PowerShell (8/8 kịch bản PASS)')
    add_screenshot_placeholder(doc, 'Hình 4.8', 'Trang Admin Audit Log (lọc BLOCKED) hiển thị toàn bộ hành vi tấn công đã bị chặn')

    # 4.7
    add_h2(doc, '4.7. Đánh giá kết quả đạt được và hạn chế')
    add_para(
        doc,
        'Qua quá trình triển khai và kiểm thử, hệ thống SecureCloud Drive đã hoàn thành 100% các mục tiêu chức năng và bảo mật đề '
        'ra: giao diện mượt mà dễ thao tác, toàn bộ tập tin lưu trên Docker Volume đều ở dạng bản mã AES-256-GCM dưới tên UUID, '
        'xác thực 2FA TOTP hoạt động chính xác và cả 8/8 kịch bản tấn công trong Bảng B4.2 đều bị ngăn chặn kèm nhật ký truy vết '
        'đầy đủ trên trang quản trị.'
    )
    add_para(
        doc,
        'Tuy vậy, sản phẩm demo vẫn tồn tại một số hạn chế nhất định do phạm vi môn học: chưa tích hợp máy quét virus chuyên sâu '
        '(ClamAV) để phát hiện mã độc nhúng trong tài liệu Office/PDF hợp lệ; việc mã hóa thực hiện ở phía máy chủ (Server-side '
        'Encryption) nên người dùng vẫn phải tin cậy máy chủ ứng dụng khi giải mã; và chưa có cơ chế cảnh báo thời gian thực '
        '(Email/Telegram/SIEM) khi số lượng sự kiện BLOCKED tăng đột biến.'
    )


def build_conclusion_and_refs(doc):
    add_chapter_title(doc, '', 'KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN', page_break=True)

    add_h2(doc, '1. Kết quả đạt được và bài học rút ra')
    add_para(
        doc,
        'Đồ tài đã xây dựng thành công nền tảng lưu trữ và chia sẻ tập tin đám mây SecureCloud Drive hoàn chỉnh từ thiết kế kiến '
        'trúc, mô hình hóa đe dọa STRIDE đến triển khai thực tế bằng Docker Compose và kiểm chứng bằng bộ kịch bản tấn công tự '
        'động. Quan trọng hơn, quá trình thực hiện cho thấy an toàn thông tin không thể chỉ dựa vào một biện pháp đơn lẻ mà cần '
        'sự phối hợp chặt chẽ theo nguyên tắc Phòng thủ theo chiều sâu (Defense in Depth): kết hợp mã hóa đường truyền (TLS), '
        'bảo vệ đầu vào (NoSQLi/XSS/Magic Bytes), xác thực mạnh (bcrypt/JWT/2FA), phân quyền chi tiết (RBAC+ACL), mã hóa lưu '
        'trữ (AES-256-GCM) và giám sát nhật ký (Audit Log).'
    )

    add_h2(doc, '2. Hạn chế còn tồn tại')
    add_bullets(doc, [
        ('Quét mã độc chuyên sâu', 'Chưa tích hợp công cụ quét chữ ký virus thời gian thực (ClamAV) đối với macro trong file DOCX/XLSX hoặc JavaScript nhúng trong PDF.'),
        ('Mã hóa đầu cuối (End-to-End Encryption)', 'Khóa giải mã vẫn đi qua RAM của máy chủ API khi xem trước và tải xuống.'),
        ('Giám sát thời gian thực và khả năng mở rộng ngang', 'Audit Log hiện lưu chung MongoDB, chưa đẩy sang hệ thống giám sát tập trung SIEM và lưu trữ file đang dùng Docker Volume đơn nút.'),
    ])

    add_h2(doc, '3. Hướng phát triển trong tương lai')
    add_bullets(doc, [
        ('Tích hợp kho lưu trữ đối tượng S3 / MinIO', 'Chuyển tầng lưu trữ tệp bản mã sang MinIO hoặc Amazon S3 để mở rộng dung lượng linh hoạt và hỗ trợ sao lưu đa vùng.'),
        ('Mã hóa phía client (Client-side E2EE)', 'Sử dụng Web Crypto API để mã hóa tập tin ngay trên trình duyệt bằng khóa dẫn xuất từ mật khẩu người dùng (Zero-Knowledge).'),
        ('Tích hợp ClamAV và hệ thống SIEM', 'Bổ sung container ClamAV quét tập tin trước khi lưu và kết nối nhật ký Audit Log với ELK Stack / Wazuh để cảnh báo xâm nhập theo thời gian thực.'),
        ('Đồng bộ đa thiết bị và quản lý phiên bản tập tin', 'Phát triển tính năng lưu lịch sử phiên bản (File Versioning) và ứng dụng đồng bộ máy tính/di động.'),
    ])

    # --- REFERENCES ---
    add_chapter_title(doc, '', 'TÀI LIỆU THAM KHẢO', page_break=True)

    refs = [
        '[1] OWASP Foundation (2021). OWASP Top 10:2021 — The Ten Most Critical Web Application Security Risks. Truy cập tại: https://owasp.org/Top10/',
        '[2] OWASP Foundation (2024). File Upload Cheat Sheet & REST Security Cheat Sheet. Truy cập tại: https://cheatsheetseries.owasp.org/',
        '[3] Grassi, P. A., Fenton, J. L., Newton, E. M., et al. (2020). NIST Special Publication 800-63B: Digital Identity Guidelines — Authentication and Lifecycle Management. National Institute of Standards and Technology. https://pages.nist.gov/800-63-3/sp800-63b.html',
        '[4] Dworkin, M. (2007). NIST Special Publication 800-38D: Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM) and GMAC. NIST. https://csrc.nist.gov/publications/detail/sp/800-38d/final',
        '[5] M\'Raihi, D., Machani, S., Pei, M., & Rydell, J. (2011). RFC 6238: TOTP: Time-Based One-Time Password Algorithm. IETF. https://datatracker.ietf.org/doc/html/rfc6238',
        '[6] Jones, M., Bradley, J., & Sakimura, N. (2015). RFC 7519: JSON Web Token (JWT). IETF. https://datatracker.ietf.org/doc/html/rfc7519',
        '[7] Rescorla, E. (2018). RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3. IETF. https://datatracker.ietf.org/doc/html/rfc8446',
        '[8] Express.js Documentation (2025). Security Best Practices for Express in Production. OpenJS Foundation. https://expressjs.com/en/advanced/best-practice-security.html',
        '[9] Mongoose Documentation (2025). Mongoose ODM v8.x Guide & Schema Validation. https://mongoosejs.com/docs/guide.html',
        '[10] MongoDB Inc. (2025). MongoDB Security Checklist & Access Control Documentation. https://www.mongodb.com/docs/manual/administration/security-checklist/',
        '[11] Docker Inc. (2025). Docker Compose & Container Security Best Practices. https://docs.docker.com/engine/security/',
        '[12] NGINX & Cloudflare (2025). Configuring HTTPS Servers (NGINX) & Cloudflare Tunnel Architecture. https://nginx.org/en/docs/http/configuring_https_servers.html',
    ]
    for ref in refs:
        p = doc.add_paragraph(ref)
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.left_indent = Cm(0.8)
        p.paragraph_format.first_line_indent = Cm(-0.8)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.line_spacing = 1.25
        p.runs[0].font.name = 'Times New Roman'
        p.runs[0].font.size = Pt(12)


def main():
    doc = Document()

    # Global style
    normal = doc.styles['Normal']
    normal.font.name = 'Times New Roman'
    normal.font.size = Pt(13)
    normal.font.color.rgb = RGBColor(15, 23, 42)
    normal.paragraph_format.line_spacing = 1.3
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    # Section 1: Front matter (4 pages, NO page numbers)
    configure_margins(doc.sections[0])
    build_front_matter(doc)

    # Section 2: Main body starting at Page 1
    sec2 = doc.add_section(WD_SECTION.NEW_PAGE)
    configure_margins(sec2)
    set_section_page_numbers(sec2, start_at=1)

    build_introduction(doc)
    build_chapter_1(doc)
    build_chapter_2(doc)
    build_chapter_3(doc)
    build_chapter_4(doc)
    build_conclusion_and_refs(doc)

    doc.save(OUT_FULL)
    print(f'Successfully generated FULL report: {OUT_FULL}')


if __name__ == '__main__':
    main()
