import os
import docx
from docx import Document
from docx.shared import Inches, Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

BASE_DIR = os.path.dirname(__file__)
DIAG_DIR = os.path.join(BASE_DIR, 'diagrams')
OUT_DOCX = os.path.join(BASE_DIR, 'BaoCao_Chuong2_va_Chuong3_SecureCloudDrive.docx')


def set_cell_shading(cell, fill_hex):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def set_cell_margins(cell, top=80, bottom=80, left=120, right=120):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for m, val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        node = OxmlElement(f'w:{m}')
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)


def add_page_number_footer(section):
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run('SecureCloud Drive — Báo cáo Chương 2 & Chương 3   |   Trang ')
    run.font.name = 'Times New Roman'
    run.font.size = Pt(10)
    run.font.color.rgb = RGBColor(100, 116, 139)

    fldSimple = OxmlElement('w:fldSimple')
    fldSimple.set(qn('w:instr'), 'PAGE')
    p._p.append(fldSimple)


def setup_document():
    doc = Document()
    for section in doc.sections:
        section.top_margin = Cm(2.5)
        section.bottom_margin = Cm(2.5)
        section.left_margin = Cm(3.0)
        section.right_margin = Cm(2.0)
        add_page_number_footer(section)

    normal = doc.styles['Normal']
    normal.font.name = 'Times New Roman'
    normal.font.size = Pt(13)
    normal.font.color.rgb = RGBColor(15, 23, 42)
    normal.paragraph_format.line_spacing = 1.3
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    return doc


def add_chapter_title(doc, chapter_label, title_text, page_break=False):
    if page_break:
        doc.add_page_break()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(14)
    r1 = p.add_run(f'{chapter_label}\n')
    r1.bold = True
    r1.font.name = 'Times New Roman'
    r1.font.size = Pt(15)
    r1.font.color.rgb = RGBColor(26, 115, 232)

    r2 = p.add_run(title_text.upper())
    r2.bold = True
    r2.font.name = 'Times New Roman'
    r2.font.size = Pt(16)
    r2.font.color.rgb = RGBColor(15, 23, 42)


def add_h2(doc, text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text)
    r.bold = True
    r.font.name = 'Times New Roman'
    r.font.size = Pt(14)
    r.font.color.rgb = RGBColor(30, 58, 138)


def add_h3(doc, text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text)
    r.bold = True
    r.italic = True
    r.font.name = 'Times New Roman'
    r.font.size = Pt(13)
    r.font.color.rgb = RGBColor(15, 23, 42)


def add_para(doc, text, first_indent=True):
    p = doc.add_paragraph(text)
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    if first_indent:
        p.paragraph_format.first_line_indent = Cm(0.8)
    p.paragraph_format.line_spacing = 1.3
    p.paragraph_format.space_after = Pt(6)
    return p


def add_bullets(doc, items):
    for lead, body in items:
        p = doc.add_paragraph(style='List Bullet')
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.line_spacing = 1.25
        p.paragraph_format.space_after = Pt(4)
        if lead:
            r1 = p.add_run(lead + ': ')
            r1.bold = True
            r1.font.name = 'Times New Roman'
            r1.font.size = Pt(13)
        r2 = p.add_run(body)
        r2.font.name = 'Times New Roman'
        r2.font.size = Pt(13)


def add_figure(doc, filename, caption, width_inches=6.0):
    img_path = os.path.join(DIAG_DIR, filename)
    p_img = doc.add_paragraph()
    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img.paragraph_format.space_before = Pt(8)
    p_img.paragraph_format.space_after = Pt(3)
    p_img.paragraph_format.keep_with_next = True
    p_img.add_run().add_picture(img_path, width=Inches(width_inches))

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_after = Pt(10)
    r = p_cap.add_run(caption)
    r.italic = True
    r.font.name = 'Times New Roman'
    r.font.size = Pt(11.5)
    r.font.color.rgb = RGBColor(51, 65, 85)


def add_styled_table(doc, caption, headers, rows, col_widths=None):
    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p_cap.paragraph_format.space_before = Pt(8)
    p_cap.paragraph_format.space_after = Pt(4)
    p_cap.paragraph_format.keep_with_next = True
    rc = p_cap.add_run(caption)
    rc.bold = True
    rc.italic = True
    rc.font.name = 'Times New Roman'
    rc.font.size = Pt(12)
    rc.font.color.rgb = RGBColor(30, 58, 138)

    table = doc.add_table(rows=len(rows) + 1, cols=len(headers))
    table.style = 'Table Grid'
    table.alignment = WD_TABLE_ALIGNMENT.CENTER

    # Header row
    hdr_cells = table.rows[0].cells
    for i, h_text in enumerate(headers):
        hdr_cells[i].text = ''
        p = hdr_cells[i].paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.15
        r = p.add_run(h_text)
        r.bold = True
        r.font.name = 'Times New Roman'
        r.font.size = Pt(11.5)
        r.font.color.rgb = RGBColor(255, 255, 255)
        set_cell_shading(hdr_cells[i], '1E3A8A')
        set_cell_margins(hdr_cells[i], top=90, bottom=90, left=100, right=100)
        hdr_cells[i].vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    # Data rows
    for r_idx, row_data in enumerate(rows):
        row_cells = table.rows[r_idx + 1].cells
        bg = 'F8FAFC' if r_idx % 2 == 1 else 'FFFFFF'
        for c_idx, val in enumerate(row_data):
            row_cells[c_idx].text = ''
            p = row_cells[c_idx].paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.15
            r = p.add_run(val)
            r.font.name = 'Times New Roman'
            r.font.size = Pt(11)
            if c_idx == 0:
                r.bold = True
            set_cell_shading(row_cells[c_idx], bg)
            set_cell_margins(row_cells[c_idx], top=70, bottom=70, left=100, right=100)
            row_cells[c_idx].vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    if col_widths:
        for row in table.rows:
            for idx, w in enumerate(col_widths):
                row.cells[idx].width = Cm(w)

    doc.add_paragraph().paragraph_format.space_after = Pt(4)


def build_chapter_2(doc):
    add_chapter_title(doc, 'CHƯƠNG 2', 'Cơ sở lý thuyết', page_break=False)

    # 2.1
    add_h2(doc, '2.1. Ba yếu tố an toàn thông tin (CIA) và nguyên tắc Security by Design')
    add_para(
        doc,
        'Trong lĩnh vực An toàn thông tin, mọi hệ thống lưu trữ và chia sẻ dữ liệu trực tuyến đều phải được xây dựng '
        'dựa trên nền tảng tam giác bảo mật CIA (Confidentiality – Integrity – Availability). Đối với một nền tảng lưu trữ '
        'tập tin đám mây như SecureCloud Drive, ba yếu tố này không chỉ mang tính lý thuyết mà phải được cụ thể hóa thành '
        'các cơ chế kỹ thuật ở từng tầng kiến trúc:'
    )
    add_bullets(doc, [
        ('Tính bí mật (Confidentiality)', 'Đảm bảo dữ liệu và tập tin của người dùng chỉ có thể được truy cập bởi chủ sở hữu hoặc những đối tượng được ủy quyền hợp lệ. Trong hệ thống, tính bí mật được bảo vệ cả khi truyền tải (Data in Transit) bằng giao thức HTTPS/TLS 1.2–1.3 và khi lưu trữ (Data at Rest) bằng thuật toán mã hóa đối xứng AES-256-GCM kết hợp kiểm soát truy cập chặt chẽ.'),
        ('Tính toàn vẹn (Integrity)', 'Đảm bảo tập tin không bị sửa đổi trái phép, giả mạo hoặc hỏng hóc trong quá trình truyền tải và lưu trữ. Chế độ GCM của thuật toán AES cung cấp thẻ xác thực (Authentication Tag 128-bit) giúp phát hiện ngay lập tức nếu bản mã bị thay đổi dù chỉ một bit; đồng thời hệ thống tính toán giá trị băm SHA-256 cho mỗi tập tin và ghi nhận lịch sử thao tác thông qua Audit Log.'),
        ('Tính sẵn sàng (Availability)', 'Đảm bảo dịch vụ luôn hoạt động ổn định, đáp ứng kịp thời nhu cầu tải lên, tải xuống và chia sẻ tập tin của người dùng hợp lệ. Hệ thống triển khai giới hạn tần suất yêu cầu (Rate Limiting), hạn mức dung lượng lưu trữ (Storage Quota) và đóng gói bằng Docker Compose để dễ dàng sao lưu và khôi phục nhanh khi xảy ra sự cố.'),
    ])
    add_para(
        doc,
        'Bên cạnh mô hình CIA, đề tài áp dụng triết lý Thiết kế an toàn ngay từ đầu (Security by Design). Thay vì xây dựng '
        'xong chức năng rồi mới vá lỗi bảo mật ở giai đoạn cuối, các nguyên tắc cốt lõi như Đặc quyền tối thiểu (Least Privilege), '
        'Mặc định an toàn (Secure by Default), Không tin cậy dữ liệu đầu vào (Never Trust User Input) và Phòng thủ theo chiều sâu '
        '(Defense in Depth) được lồng ghép trực tiếp vào giai đoạn phân tích kiến trúc, thiết kế cơ sở dữ liệu và lập trình API.'
    )

    # 2.2
    add_h2(doc, '2.2. OWASP Top 10 và các lỗ hổng liên quan đến lưu trữ tập tin')
    add_para(
        doc,
        'OWASP Top 10 (phiên bản 2021) là danh mục tiêu chuẩn quốc tế tổng hợp 10 nhóm rủi ro bảo mật nghiêm trọng và phổ biến '
        'nhất đối với các ứng dụng web. Đối với hệ thống lưu trữ tập tin đám mây, nơi người dùng thường xuyên tải lên dữ liệu nhị phân '
        'từ bên ngoài và chia sẻ tài nguyên qua các định danh (ID) hoặc liên kết công khai, bề mặt tấn công tập trung mạnh vào các '
        'nhóm lỗ hổng như Broken Access Control (IDOR), Cryptographic Failures, Injection (NoSQL Injection, XSS) và Identification '
        'and Authentication Failures. Bảng B2.1 trình bày ánh xạ giữa các hạng mục OWASP Top 10 và biện pháp phòng thủ thực tế được '
        'triển khai trong SecureCloud Drive.'
    )

    add_styled_table(
        doc,
        'Bảng B2.1: Ánh xạ OWASP Top 10 (2021) với các biện pháp bảo mật áp dụng trong SecureCloud Drive',
        ['Mã OWASP', 'Nhóm lỗ hổng', 'Nguy cơ cụ thể với lưu trữ file', 'Biện pháp áp dụng trong đề tài'],
        [
            ['A01:2021', 'Broken Access Control', 'User A sửa fileId để tải/xóa file của User B (IDOR); truy cập trái phép trang Admin.', 'Kết hợp RBAC (user/admin) và ACL theo từng file (owner/editor/viewer); kiểm tra quyền sở hữu ở mọi endpoint; trả về 403 & ghi Audit Log.'],
            ['A02:2021', 'Cryptographic Failures', 'Lộ mật khẩu dạng plaintext; rò rỉ nội dung tập tin khi ổ đĩa máy chủ bị đánh cắp; nghe lén HTTP.', 'Băm mật khẩu bằng bcrypt (cost 12); mã hóa tập tin bằng AES-256-GCM (Envelope Encryption); bắt buộc HTTPS/TLS 1.2–1.3 qua Nginx.'],
            ['A03:2021', 'Injection (NoSQLi & XSS)', 'Chèn toán tử {"$ne": null} vào form login; đặt tên file chứa <script> để thực thi XSS.', 'Middleware chặn mọi khóa bắt đầu bằng "$" hoặc chứa "." (trả về 400); làm sạch chuỗi HTML/script ở đầu vào và tên file; bật header CSP.'],
            ['A04:2021', 'Insecure Design', 'Không giới hạn lượt tải/thời hạn link chia sẻ; cho phép upload tập tin tùy ý gây chiếm đĩa.', 'Thiết kế mô hình đe dọa STRIDE; áp dụng Storage Quota theo user; link công khai hỗ trợ mật khẩu, hạn sử dụng và giới hạn lượt tải.'],
            ['A05:2021', 'Security Misconfiguration', 'Lộ thông tin phiên bản máy chủ; cấu hình CORS mở rộng (*); thiếu security headers.', 'Cấu hình Helmet (CSP, nosniff, HSTS), ẩn server_tokens trên Nginx, giới hạn CORS whitelist, chạy container bằng non-root user.'],
            ['A07:2021', 'Identification & Auth Failures', 'Tấn công brute-force mật khẩu; đánh cắp hoặc giả mạo token phiên đăng nhập.', 'Áp dụng Rate Limit (tối đa 5 lần/phút ở login -> 429); JWT chữ ký HMAC-SHA256; Refresh Token httpOnly xoay vòng; bật 2FA TOTP.'],
            ['A08:2021', 'Software & Data Integrity Failures', 'Tải lên mã độc đổi đuôi (.exe -> .jpg); ghi đè file hệ thống qua Path Traversal.', 'Whitelist đuôi file, kiểm tra chữ ký nhị phân Magic Bytes, chặn ký tự "../", lưu file bằng UUID ngẫu nhiên; xác thực GCM authTag.'],
            ['A09:2021', 'Security Logging & Monitoring Failures', 'Không phát hiện được hành vi dò quét IDOR, brute-force hay upload mã độc.', 'Ghi nhận đầy đủ sự kiện vào collection auditLogs kèm IP, User-Agent, trạng thái (success/failure/blocked) và trang giám sát cho Admin.'],
        ],
        col_widths=[2.2, 3.3, 4.6, 5.9]
    )

    # 2.3
    add_h2(doc, '2.3. Xác thực: mật khẩu băm (bcrypt), JWT, Refresh Token và 2FA TOTP')
    add_para(
        doc,
        'Xác thực (Authentication) là tuyến phòng thủ đầu tiên nhằm xác minh danh tính người dùng trước khi cấp quyền truy cập '
        'tài nguyên. Một cơ chế xác thực hiện đại cần giải quyết đồng thời bài toán lưu trữ mật khẩu an toàn, duy trì phiên đăng '
        'nhập phi trạng thái (stateless) và bổ sung yếu tố xác thực thứ hai chống đánh cắp tài khoản.'
    )
    add_bullets(doc, [
        ('Băm mật khẩu với bcrypt', 'Khác với các hàm băm nhanh như MD5 hay SHA-256 dễ bị bẻ khóa bằng bảng cầu vồng (rainbow table) hoặc GPU, bcrypt là hàm dẫn xuất khóa có chủ đích chạy chậm dựa trên thuật toán Blowfish. Mỗi mật khẩu được tự động sinh một chuỗi muối ngẫu nhiên (salt 128-bit) và lặp theo hệ số chi phí (cost factor = 12, tương đương 2^12 vòng lặp), làm giảm mạnh hiệu quả của tấn công dò mật khẩu ngoại tuyến.'),
        ('JSON Web Token (JWT – RFC 7519)', 'JWT gồm 3 phần mã hóa Base64URL ngăn cách bởi dấu chấm: Header (thuật toán ký HS256), Payload (chứa sub, email, role, iat, exp) và Signature. Mọi nỗ lực sửa đổi payload (ví dụ nâng quyền role thành admin) sẽ làm sai lệch chữ ký số và bị máy chủ từ chối ngay lập tức với mã lỗi 401 Unauthorized.'),
        ('Cơ chế Access Token kết hợp Refresh Token Rotation', 'Để cân bằng giữa hiệu năng và độ an toàn, hệ thống phát hành Access Token có thời hạn ngắn (15 phút) gửi qua header Authorization: Bearer, đi kèm Refresh Token có thời hạn dài hơn (7 ngày) được lưu trong Cookie với các cờ bảo mật httpOnly (chặn JavaScript/XSS đọc trộm), Secure (chỉ truyền qua HTTPS) và SameSite=Strict (chống CSRF). Giá trị băm SHA-256 của Refresh Token được lưu trong MongoDB và thực hiện xoay vòng (rotation) mỗi khi cấp mới, cho phép thu hồi phiên đăng nhập khi người dùng đăng xuất.'),
        ('Xác thực 2 yếu tố 2FA TOTP (RFC 6238)', 'Time-based One-Time Password tạo ra mã xác thực 6 chữ số thay đổi mỗi 30 giây từ khóa bí mật chia sẻ giữa máy chủ và ứng dụng Authenticator (Google Authenticator, Authy) theo công thức HMAC-SHA1(Secret, floor(Timestamp / 30)). Khi tài khoản bật 2FA, quá trình đăng nhập chia thành 2 bước rõ rệt: kiểm tra mật khẩu (trả về tempToken thời hạn 5 phút) và xác minh mã TOTP trước khi cấp phiên truy cập chính thức.'),
    ])
    add_figure(doc, 'hinh_2_2.png', 'Hình 2.2: Luồng xác thực JWT Access Token và cơ chế Refresh Token Rotation', width_inches=6.1)

    # 2.4
    add_h2(doc, '2.4. Kiểm soát truy cập: RBAC kết hợp ACL theo từng tập tin và nguy cơ IDOR')
    add_para(
        doc,
        'Sau khi xác thực danh tính, hệ thống cần thực hiện phân quyền (Authorization) để quyết định người dùng được phép thực '
        'hiện thao tác nào trên tài nguyên nào. Nếu chỉ sử dụng mô hình Kiểm soát truy cập theo vai trò (RBAC – Role-Based Access '
        'Control) với hai vai trò Admin và User thì vẫn chưa đủ cho bài toán lưu trữ đám mây, bởi hai người dùng cùng vai trò User '
        'không được phép đọc hay xóa tập tin của nhau trừ khi có sự cho phép rõ ràng.'
    )
    add_para(
        doc,
        'Do đó, SecureCloud Drive kết hợp RBAC ở cấp hệ thống với Danh sách kiểm soát truy cập (ACL – Access Control List) ở cấp '
        'độ từng tập tin thông qua collection shares. Cụ thể, mỗi tài nguyên file luôn gắn với một chủ sở hữu (owner); chủ sở hữu '
        'có thể cấp quyền Viewer (chỉ xem trước và tải xuống) hoặc Editor (xem, tải xuống và đổi tên) cho các người dùng cụ thể. '
        'Tại mọi endpoint thao tác tập tin (/api/files/:id, /download, /preview, /rename, /trash), máy chủ luôn thực hiện kiểm tra '
        'quan hệ sở hữu và bảng ACL dựa trên req.user._id trích xuất từ JWT đã xác thực. Cách tiếp cận này triệt tiêu triệt để lỗ '
        'hổng Tham chiếu đối tượng trực tiếp không an toàn (IDOR – Insecure Direct Object Reference), vốn cho phép kẻ tấn công thay '
        'đổi ID tập tin trên URL để chiếm đoạt dữ liệu của người khác.'
    )

    # 2.5
    add_h2(doc, '2.5. Mã hóa: TLS khi truyền, AES-256-GCM khi lưu và quản lý khóa')
    add_para(
        doc,
        'Bảo vệ dữ liệu bằng mật mã học được chia thành hai trạng thái: dữ liệu đang truyền tải (Data in Transit) và dữ liệu đang '
        'lưu trữ (Data at Rest). Trên đường truyền mạng giữa trình duyệt và máy chủ, Nginx thiết lập kết nối HTTPS sử dụng giao thức '
        'TLS 1.2/1.3 nhằm ngăn chặn tấn công nghe lén (Sniffing) và tấn công trung gian (Man-in-the-Middle). Đồng thời, header HSTS '
        '(Strict-Transport-Security) buộc trình duyệt luôn giao tiếp qua kênh mã hóa.'
    )
    add_para(
        doc,
        'Đối với dữ liệu lưu trên ổ đĩa (Docker Volume), hệ thống sử dụng thuật toán mã hóa xác thực AES-256-GCM (Galois/Counter '
        'Mode) theo kiến trúc Mã hóa phong bì (Envelope Encryption). Khi người dùng tải lên một tập tin, hệ thống sinh ngẫu nhiên '
        'một khóa mã hóa dữ liệu riêng (DEK – Data Encryption Key, 256-bit) cùng vector khởi tạo ngẫu nhiên (IV – 96-bit) để mã hóa '
        'nội dung tập tin, tạo ra bản mã và thẻ xác thực toàn vẹn AuthTag (128-bit). Sau đó, chính khóa DEK này lại được mã hóa '
        '(wrap) bằng khóa chính (KEK – Master Encryption Key) nạp từ biến môi trường, rồi lưu metadata mã hóa vào MongoDB. Bản mã '
        'tập tin được ghi ra đĩa dưới tên tệp UUID ngẫu nhiên (.enc). Nhờ đó, ngay cả khi kẻ tấn công chiếm được quyền đọc trực tiếp '
        'thư mục lưu trữ trên máy chủ hoặc Docker volume, toàn bộ tập tin đều ở dạng nhị phân vô nghĩa không thể giải mã.'
    )

    add_styled_table(
        doc,
        'Bảng B2.2: So sánh các thuật toán mã hóa đối xứng phổ biến cho lưu trữ tập tin',
        ['Tiêu chí', 'AES-256-CBC', 'AES-256-GCM (Đề tài chọn)', 'ChaCha20-Poly1305'],
        [
            ['Độ dài khóa', '256-bit', '256-bit', '256-bit'],
            ['Xác thực toàn vẹn (AEAD)', 'Không (phải ghép thêm HMAC riêng, dễ sai sót padding oracle)', 'Có sẵn (AuthTag 128-bit tích hợp)', 'Có sẵn (Poly1305 128-bit tích hợp)'],
            ['Khả năng xử lý song song', 'Mã hóa tuần tự, khó tối ưu đa luồng', 'Hỗ trợ mã hóa & giải mã song song tốc độ cao', 'Hiệu năng rất tốt trên CPU không có AES-NI'],
            ['Hỗ trợ phần cứng (AES-NI)', 'Có trên hầu hết CPU máy chủ x86_64', 'Có, tốc độ cực nhanh với Node.js crypto', 'Không dùng AES-NI (chạy thuần phần mềm)'],
            ['Mức độ phù hợp cho đề tài', 'Trung bình (rủi ro lỗi triển khai Padding Oracle)', 'Rất cao (chuẩn NIST SP 800-38D, hỗ trợ gốc trong Node.js)', 'Cao (thường ưu tiên trên thiết bị di động/ARM)'],
        ],
        col_widths=[3.4, 4.1, 4.4, 4.1]
    )

    # 2.6
    add_h2(doc, '2.6. Bảo mật tải lên tập tin (Secure File Upload)')
    add_para(
        doc,
        'Chức năng tải tập tin lên (File Upload) là một trong những điểm xâm nhập nguy hiểm nhất của ứng dụng web. Nếu máy chủ chỉ '
        'kiểm tra phần mở rộng tên file hoặc header Content-Type do trình duyệt gửi lên, kẻ tấn công có thể dễ dàng đổi tên tệp thực '
        'thi độc hại (ví dụ malware.exe hoặc web shell .php) thành photo.jpg để vượt qua bộ lọc. Để phòng ngừa toàn diện, quy trình '
        'tiếp nhận tập tin trong SecureCloud Drive áp dụng chuỗi 6 lớp kiểm soát:'
    )
    add_bullets(doc, [
        ('Danh sách trắng phần mở rộng (Extension Whitelist)', 'Chỉ cho phép các định dạng an toàn đã được định nghĩa rõ (JPG, PNG, GIF, WEBP, PDF, DOCX, XLSX, PPTX, ZIP, TXT, CSV, JSON, MD), từ chối mặc định mọi đuôi thực thi hoặc script (.exe, .sh, .bat, .js, .html, .svg).'),
        ('Kiểm tra chữ ký nhị phân (Magic Bytes Inspection)', 'Đọc trực tiếp các byte đầu tiên của luồng dữ liệu nhị phân để đối chiếu với định dạng khai báo (ví dụ JPEG phải bắt đầu bằng FF D8 FF, PNG bằng 89 50 4E 47, PDF bằng %PDF-). Đặc biệt, hệ thống chủ động chặn các chữ ký tệp thực thi nguy hiểm như Windows PE/EXE (4D 5A – MZ), Linux ELF (7F 45 4C 46) hay shell script (#!) ngay cả khi bị đổi đuôi.'),
        ('Giới hạn kích thước tập tin và hạn mức (File Size & Quota)', 'Cấu hình đồng bộ giới hạn kích thước tối đa tại cả Nginx (client_max_body_size 30m) và Multer (25 MB/file), kết hợp kiểm tra hạn mức dung lượng của từng người dùng để chống tấn công làm đầy ổ đĩa.'),
        ('Chống Path Traversal và đổi tên tệp ngẫu nhiên', 'Kiểm tra và từ chối ngay các tên tập tin chứa chuỗi điều hướng thư mục ("..", "/", "\\", ký tự null). Trên ổ đĩa vật lý, hệ thống tuyệt đối không dùng tên do người dùng cung cấp mà sinh khóa lưu trữ ngẫu nhiên dạng UUID (<uuid>.enc).'),
        ('Phục vụ tập tin an toàn khi tải/xem trước', 'Luôn trả kèm header X-Content-Type-Options: nosniff để ngăn trình duyệt tự đoán kiểu MIME (MIME Sniffing) và thực thi mã độc ẩn trong ảnh hoặc tài liệu.'),
        ('Hướng mở rộng quét mã độc (Antivirus Scanning)', 'Trong môi trường triển khai thực tế quy mô lớn, luồng upload có thể tích hợp thêm dịch vụ quét virus như ClamAV thông qua TCP daemon trước khi mã hóa và lưu trữ lâu dài.'),
    ])

    # 2.7
    add_h2(doc, '2.7. Chống NoSQL Injection và Cross-Site Scripting (XSS)')
    add_para(
        doc,
        'MongoDB sử dụng cấu trúc truy vấn dạng tài liệu JSON/BSON với các toán tử đặc biệt bắt đầu bằng ký tự "$" như $ne, $gt, '
        '$regex, $where. Nếu ứng dụng truyền trực tiếp đối tượng req.body từ client vào câu lệnh Mongoose (ví dụ User.findOne({ email: '
        'req.body.email })), kẻ tấn công có thể gửi payload {"email": {"$ne": null}, "password": {"$ne": null}} nhằm vượt qua bước '
        'kiểm tra đăng nhập (NoSQL Injection). Để ngăn chặn, hệ thống vừa cài đặt middleware đệ quy noSqlInjectionGuard quét toàn bộ '
        'body, query, params để chặn ngay mọi khóa chứa "$" hoặc "." (trả về mã 400 và ghi Audit Log), vừa ép kiểu kiểm tra dữ liệu '
        'đầu vào phải là chuỗi (typeof email === "string") tại tầng controller.'
    )
    add_para(
        doc,
        'Đối với tấn công Cross-Site Scripting (XSS) — đặc biệt là Stored XSS thông qua việc đặt tên tập tin hoặc thư mục chứa mã '
        'JavaScript độc hại như <script>alert(1)</script> — hệ thống áp dụng phòng thủ hai lớp: ở phía máy chủ, hàm sanitizeDisplayName '
        'loại bỏ hoàn toàn các thẻ HTML, khối <script>, thuộc tính sự kiện (onclick, onerror) và giao thức javascript:; ở phía trình '
        'duyệt, React tự động mã hóa thực thể HTML (auto-escaping) khi render dữ liệu ra DOM kết hợp chính sách Content Security '
        'Policy (CSP) từ Helmet nhằm vô hiệu hóa mã script nội tuyến không hợp lệ.'
    )

    # 2.8
    add_h2(doc, '2.8. Chống CSRF, cấu hình CORS và Security Headers (Helmet, CSP)')
    add_para(
        doc,
        'Tấn công giả mạo yêu cầu liên trang (CSRF – Cross-Site Request Forgery) lợi dụng việc trình duyệt tự động đính kèm cookie '
        'xác thực khi gửi yêu cầu từ một trang web độc hại sang ứng dụng đích. Trong kiến trúc của SecureCloud Drive, Access Token '
        'được truyền qua HTTP Header Authorization: Bearer (trình duyệt không tự động gửi kèm như cookie), còn Refresh Token trong '
        'cookie được cấu hình thuộc tính SameSite=Strict kết hợp phạm vi đường dẫn hẹp (path: /api/auth), giúp ngăn chặn hiệu quả '
        'các yêu cầu giả mạo từ tên miền ngoài.'
    )
    add_para(
        doc,
        'Cùng với đó, chính sách CORS (Cross-Origin Resource Sharing) được cấu hình theo danh sách trắng (chỉ chấp nhận nguồn gốc '
        'từ địa chỉ ứng dụng hợp lệ thay vì dấu "*"). Lớp phòng vệ trình duyệt còn được gia cố bằng thư viện Helmet và cấu hình '
        'Nginx với các HTTP Security Headers quan trọng: Content-Security-Policy (chống XSS/data injection), X-Frame-Options: '
        'SAMEORIGIN (chống Clickjacking), X-Content-Type-Options: nosniff (chống MIME sniffing), Strict-Transport-Security (bắt '
        'buộc HTTPS) và Referrer-Policy (hạn chế rò rỉ đường dẫn liên kết chia sẻ qua header Referer).'
    )

    # 2.9
    add_h2(doc, '2.9. Rate Limiting, chống Brute-force và giảm thiểu DDoS')
    add_para(
        doc,
        'Các endpoint nhạy cảm như đăng nhập (/api/auth/login) và xác minh 2FA (/api/auth/verify-2fa) thường là mục tiêu của các '
        'cuộc tấn công dò mật khẩu tự động (Brute-force, Credential Stuffing). Hệ thống sử dụng thư viện express-rate-limit với '
        'hai cấp độ kiểm soát: bộ giới hạn toàn cục cho toàn bộ API (tối đa 200 yêu cầu/phút/IP) nhằm giảm thiểu nguy cơ cạn kiệt '
        'tài nguyên do DDoS lớp ứng dụng, và bộ giới hạn nghiêm ngặt cho luồng xác thực (tối đa 5 yêu cầu/phút/IP). Khi vượt ngưỡng, '
        'máy chủ lập tức từ chối xử lý với mã trạng thái HTTP 429 Too Many Requests và ghi nhận cảnh báo vào bảng Audit Log.'
    )

    # 2.10
    add_h2(doc, '2.10. Ghi nhật ký (Audit Log), giám sát và sao lưu, khôi phục')
    add_para(
        doc,
        'Một hệ thống bảo mật không thể thiếu khả năng quan sát và truy vết sau sự cố (Accountability & Non-repudiation). Mọi sự '
        'kiện quan trọng trong SecureCloud Drive — bao gồm đăng ký, đăng nhập thành công/thất bại, bật/tắt 2FA, tải lên/tải xuống, '
        'chia sẻ, quản trị người dùng và đặc biệt là các hành vi tấn công bị chặn (NoSQL Injection, IDOR, Magic Bytes sai, Path '
        'Traversal, Brute-force 429, JWT giả mạo) — đều được lưu vào collection auditLogs kèm dấu thời gian, địa chỉ IP, User-Agent '
        'và phân loại trạng thái (success, failure, blocked).'
    )
    add_para(
        doc,
        'Về sao lưu và khôi phục (Backup & Recovery), toàn bộ dữ liệu bền vững của hệ thống được tách biệt rõ ràng vào hai Docker '
        'Volume độc lập là mongo_data (cơ sở dữ liệu metadata và khóa DEK đã mã hóa) và encrypted_storage (các khối bản mã tập tin). '
        'Trong vận hành thực tế, quản trị viên có thể định kỳ chạy lệnh mongodump kết hợp đồng bộ volume bản mã sang kho lưu trữ '
        'dự phòng ngoại tuyến; đặc biệt khóa chính MASTER_ENCRYPTION_KEY phải được sao lưu tách biệt trong kho bí mật (Vault/KMS) '
        'để đảm bảo an toàn khi bản sao lưu bị lộ.'
    )

    # 2.11
    add_h2(doc, '2.11. Container hóa với Docker và nguyên tắc Defense in Depth')
    add_para(
        doc,
        'Container hóa bằng Docker và điều phối qua Docker Compose giúp đóng gói đồng nhất môi trường thực thi giữa giai đoạn phát '
        'triển và triển khai, đồng thời mang lại lợi ích bảo mật lớn nhờ cơ chế cô lập tiến trình và mạng. Trong hệ thống đề tài, '
        'chỉ duy nhất container Nginx mở cổng 80/443 ra bên ngoài; các dịch vụ cốt lõi như MongoDB (27017) và Node.js API (5000) '
        'chỉ giao tiếp bên trong mạng bridge nội bộ (securecloud-net), không phơi bày cổng trực tiếp ra Internet. Ngoài ra, '
        'container API được cấu hình chạy dưới quyền người dùng không phải root (appuser) nhằm hạn chế tối đa thiệt hại nếu xảy ra '
        'lỗ hổng thực thi mã từ xa.'
    )
    add_para(
        doc,
        'Tổng hợp toàn bộ các cơ chế từ Mục 2.1 đến 2.11 tạo thành kiến trúc Phòng thủ theo chiều sâu (Defense in Depth) gồm 5 lớp '
        'bảo vệ đồng tâm như minh họa ở Hình 2.1. Ngay cả khi một lớp phòng thủ bị vượt qua, các lớp kế tiếp vẫn tiếp tục ngăn chặn '
        'và ghi nhận hành vi xâm nhập.'
    )
    add_figure(doc, 'hinh_2_1.png', 'Hình 2.1: Sơ đồ mô hình Phòng thủ theo chiều sâu (Defense in Depth) của SecureCloud Drive', width_inches=6.0)


def build_chapter_3(doc):
    add_chapter_title(doc, 'CHƯƠNG 3', 'Phân tích và thiết kế hệ thống', page_break=True)

    # 3.1
    add_h2(doc, '3.1. Yêu cầu chức năng và yêu cầu phi chức năng')
    add_para(
        doc,
        'Từ bài toán thực tế và mục tiêu bảo mật đã xác định ở Chương 1, hệ thống SecureCloud Drive được thiết kế tập trung vào '
        'các nhóm chức năng thiết yếu của một nền tảng lưu trữ đám mây cá nhân và nhóm làm việc, đồng thời đặt ra các yêu cầu phi '
        'chức năng khắt khe về an toàn thông tin, hiệu năng và khả năng kiểm chứng. Bảng B3.1 liệt kê chi tiết các yêu cầu chức năng.'
    )

    add_styled_table(
        doc,
        'Bảng B3.1: Danh sách yêu cầu chức năng của hệ thống SecureCloud Drive',
        ['Mã YC', 'Nhóm chức năng', 'Mô tả chi tiết'],
        [
            ['FR-01', 'Xác thực & Tài khoản', 'Đăng ký tài khoản mới, đăng nhập bằng email/mật khẩu, đăng xuất, tự động làm mới phiên (Refresh Token).'],
            ['FR-02', 'Xác thực 2 lớp (2FA)', 'Cho phép người dùng tạo mã QR TOTP, kích hoạt và tắt 2FA; yêu cầu mã OTP 6 số khi đăng nhập nếu đã bật.'],
            ['FR-03', 'Quản lý tập tin & thư mục', 'Tạo thư mục phân cấp (hỗ trợ breadcrumb), tải lên/tải xuống tập tin, đổi tên, tìm kiếm theo tên, xem trước trực tiếp ảnh (JPG/PNG/GIF/WEBP), PDF và tập tin văn bản.'],
            ['FR-04', 'Thùng rác & Dung lượng', 'Chuyển tập tin/thư mục vào thùng rác, khôi phục từ thùng rác, xóa vĩnh viễn hoặc dọn sạch thùng rác kèm cập nhật lại dung lượng đã sử dụng (Storage Quota).'],
            ['FR-05', 'Chia sẻ nội bộ (ACL)', 'Chia sẻ tập tin cho người dùng khác qua email với hai mức quyền Viewer (chỉ xem/tải) và Editor (xem/tải/đổi tên); thu hồi quyền chia sẻ bất kỳ lúc nào.'],
            ['FR-06', 'Link chia sẻ công khai', 'Tạo liên kết công khai có token ngẫu nhiên kèm tùy chọn mật khẩu bảo vệ, thời hạn hết hạn và giới hạn số lượt tải tối đa; hỗ trợ trang tải công khai cho khách.'],
            ['FR-07', 'Quản trị & Giám sát', 'Trang Admin thống kê tổng quan hệ thống (số user, số file, dung lượng, số sự kiện bị chặn), quản lý khóa/mở khóa tài khoản, điều chỉnh quota và lọc xem Audit Log.'],
        ],
        col_widths=[1.8, 3.8, 10.4]
    )

    add_para(doc, 'Các yêu cầu phi chức năng trọng tâm của hệ thống bao gồm:')
    add_bullets(doc, [
        ('Bảo mật (Security)', '100% tập tin lưu trữ được mã hóa AES-256-GCM; mật khẩu băm bằng bcrypt; toàn bộ lưu lượng đi qua HTTPS/TLS; chặn toàn bộ 8 kịch bản tấn công phổ biến (NoSQL Injection, XSS, IDOR, Magic Bytes giả mạo, Path Traversal, Brute-force, Link quá hạn/quá lượt, JWT giả mạo).'),
        ('Hiệu năng & Giới hạn tài nguyên', 'Thời gian phản hồi API trung bình dưới 300 ms đối với các thao tác metadata; hỗ trợ tải lên tập tin tối đa 25 MB/tệp và cấp hạn mức mặc định 500 MB/người dùng.'),
        ('Khả năng triển khai & Bảo trì', 'Toàn bộ hệ thống đóng gói thành các container Docker độc lập, khởi chạy bằng một lệnh docker compose up --build -d, tách biệt mã nguồn, cấu hình môi trường và dữ liệu lưu trữ.'),
        ('Tính thân thiện giao diện', 'Giao diện web React trực quan tương tự Google Drive, hỗ trợ phản hồi lỗi rõ ràng bằng tiếng Việt và hiển thị trực quan trạng thái mã hóa AES-256-GCM, 2FA và hạn mức bộ nhớ.'),
    ])

    # 3.2
    add_h2(doc, '3.2. Mô hình đe dọa STRIDE theo từng luồng nghiệp vụ')
    add_para(
        doc,
        'Để nhận diện có hệ thống các mối nguy cơ bảo mật trước khi lập trình, đề tài áp dụng mô hình đe dọa STRIDE của Microsoft '
        'gồm 6 nhóm: Spoofing (Giả mạo danh tính), Tampering (Sửa đổi dữ liệu), Repudiation (Chối bỏ hành vi), Information Disclosure '
        '(Lộ lọt thông tin), Denial of Service (Từ chối dịch vụ) và Elevation of Privilege (Leo thang đặc quyền). Bảng B3.2 phân '
        'tích các mối đe dọa trên 4 luồng nghiệp vụ cốt lõi: Đăng nhập, Tải lên (Upload), Chia sẻ (Share) và Tải xuống (Download).'
    )

    add_styled_table(
        doc,
        'Bảng B3.2: Phân tích mô hình đe dọa STRIDE cho các luồng nghiệp vụ chính',
        ['Luồng nghiệp vụ', 'Loại STRIDE', 'Kịch bản đe dọa cụ thể', 'Biện pháp giảm thiểu thiết kế'],
        [
            ['Đăng nhập (Login & 2FA)', 'Spoofing (S)\nDoS (D)\nTampering (T)', 'Kẻ tấn công dò mật khẩu (brute-force), gửi payload NoSQLi {"$ne": null}, hoặc sửa payload JWT để giả danh Admin.', 'Rate limit 5 lần/phút (429); chặn NoSQLi (400); bcrypt cost 12; bắt buộc xác minh chữ ký JWT (401); hỗ trợ 2FA TOTP.'],
            ['Tải lên tập tin (Upload)', 'Tampering (T)\nElevation (E)\nDoS (D)', 'Đổi đuôi .exe thành .jpg để tải mã độc; chèn "../../etc/passwd" để ghi đè file hệ thống; chèn <script> vào tên file; upload file lớn làm đầy ổ đĩa.', 'Kiểm tra Magic Bytes & whitelist; chặn Path Traversal; lưu đĩa bằng UUID; lọc XSS tên file; giới hạn 25 MB/file & Storage Quota.'],
            ['Chia sẻ tập tin (Share & Link)', 'Info Disclosure (I)\nRepudiation (R)', 'Lộ link chia sẻ công khai cho người ngoài sử dụng vô thời hạn; chia sẻ nhầm quyền Editor; không truy vết được ai đã chia sẻ.', 'Link dùng token 24-byte ngẫu nhiên; hỗ trợ mật khẩu (bcrypt), hạn sử dụng, giới hạn lượt tải (410 khi quá hạn); ghi Audit Log.'],
            ['Tải xuống & Xem trước (Download)', 'Info Disclosure (I)\nElevation (E)\nTampering (T)', 'User A đoán fileId của User B để tải trộm (IDOR); kẻ xâm nhập đọc trực tiếp ổ đĩa; bản mã bị sửa đổi trên đĩa; trình duyệt thực thi HTML/JS khi xem trước.', 'Kiểm tra quyền Owner/ACL (403 IDOR); mã hóa AES-256-GCM kiểm chứng AuthTag khi giải mã; header X-Content-Type-Options: nosniff.'],
        ],
        col_widths=[2.8, 2.5, 5.2, 5.5]
    )

    # 3.3
    add_h2(doc, '3.3. Kiến trúc tổng thể hệ thống')
    add_para(
        doc,
        'Hệ thống SecureCloud Drive được tổ chức theo mô hình kiến trúc Client – Reverse Proxy – Application API – Database & '
        'Encrypted Storage, triển khai hoàn chỉnh qua 4 container trong Docker Compose như thể hiện ở Hình 3.1:'
    )
    add_bullets(doc, [
        ('Client (React Vite SPA)', 'Chạy trên trình duyệt người dùng, giao tiếp với hệ thống duy nhất qua giao thức HTTPS (cổng 443). Giao diện quản lý trạng thái đăng nhập bằng AuthContext và sử dụng Axios interceptor để tự động đính kèm Access Token cũng như gọi làm mới phiên khi nhận mã 401.'),
        ('Nginx Reverse Proxy (Container nginx)', 'Đóng vai trò cổng vào duy nhất (Single Entry Point), thực hiện chuyển hướng toàn bộ lưu lượng HTTP (cổng 80) sang HTTPS (cổng 443), kết thúc phiên TLS (TLS Termination), chèn các Security Headers và định tuyến đường dẫn /api/* tới container api, các đường dẫn còn lại tới container web.'),
        ('API Server (Container api – Node.js + Express)', 'Xử lý toàn bộ nghiệp vụ và áp dụng chuỗi lớp bảo mật: Helmet, CORS, Rate Limiter, NoSQL Injection Guard, XSS Sanitizer, xác thực JWT/2FA, kiểm tra ACL/IDOR, kiểm tra Magic Bytes và mã hóa/giải mã AES-256-GCM.'),
        ('Cơ sở dữ liệu MongoDB (Container mongo)', 'Lưu trữ 5 collection có cấu trúc rõ ràng (users, files, shares, shareLinks, auditLogs) trên Docker volume mongo_data, hoàn toàn cô lập trong mạng nội bộ securecloud-net.'),
        ('Kho lưu trữ tập tin mã hóa (Volume encrypted_storage)', 'Lưu trữ các tệp nhị phân đã mã hóa AES-256-GCM dưới tên <uuid>.enc, tách biệt hoàn toàn với metadata trong MongoDB.'),
    ])
    add_figure(doc, 'hinh_3_1.png', 'Hình 3.1: Kiến trúc tổng thể hệ thống SecureCloud Drive trên nền tảng Docker Compose', width_inches=6.2)

    # 3.4
    add_h2(doc, '3.4. Biểu đồ Use Case')
    add_para(
        doc,
        'Hệ thống xác định ba tác nhân chính tương tác với SecureCloud Drive là Khách chưa đăng nhập (Guest), Người dùng đã xác '
        'thực (User) và Quản trị viên (Admin). Trong đó, Khách chỉ được phép đăng ký, đăng nhập và tải tập tin thông qua liên kết '
        'chia sẻ công khai hợp lệ; Người dùng sở hữu toàn bộ nghiệp vụ lưu trữ, chia sẻ và thiết lập 2FA; Quản trị viên kế thừa '
        'khả năng đăng nhập và sở hữu các ca sử dụng giám sát người dùng, dung lượng và Audit Log như minh họa tại Hình 3.2.'
    )
    add_figure(doc, 'hinh_3_2.png', 'Hình 3.2: Biểu đồ Use Case tổng quát của hệ thống SecureCloud Drive', width_inches=6.0)

    # 3.5
    add_h2(doc, '3.5. Thiết kế cơ sở dữ liệu (MongoDB)')
    add_para(
        doc,
        'Cơ sở dữ liệu MongoDB của hệ thống gồm 5 collection chính: users, files, shares, shareLinks và auditLogs. Việc mô hình '
        'hóa bằng Mongoose giúp ràng buộc chặt chẽ kiểu dữ liệu, thiết lập các chỉ mục (index) phục vụ truy vấn nhanh và đảm bảo '
        'tính nhất quán quan hệ giữa người dùng, tập tin và quyền chia sẻ. Sơ đồ thực thể liên kết (ERD) được trình bày tại Hình 3.3.'
    )
    add_figure(doc, 'hinh_3_3.png', 'Hình 3.3: Sơ đồ thực thể liên kết (ERD) của 5 collection trong MongoDB', width_inches=6.2)

    add_bullets(doc, [
        ('Collection users', 'Lưu thông tin tài khoản (name, email duy nhất, passwordHash băm bcrypt), vai trò (role: user/admin), cấu hình 2FA (twoFactorEnabled, twoFactorSecret, twoFactorTempSecret), hạn mức dung lượng (storageUsed, storageQuota), trạng thái hoạt động (isActive) và mảng refreshTokens (lưu SHA-256 hash cùng IP và User-Agent của tối đa 5 phiên).'),
        ('Collection files', 'Lưu metadata của cả tập tin và thư mục (name đã lọc XSS, type: file/folder, mimeType, extension, size, owner tham chiếu users, parentFolder tham chiếu đệ quy files). Đối với tập tin, lưu thêm storageKey (<uuid>.enc), giá trị băm sha256, cờ thùng rác (isTrashed, trashedAt) và đối tượng encryption chứa đầy đủ tham số mã hóa phong bì (algorithm, iv, authTag, encryptedDek, dekIv, dekAuthTag).'),
        ('Collection shares', 'Lưu bảng ACL chia sẻ nội bộ giữa chủ sở hữu (owner) và người được chia sẻ (sharedWith) trên một tập tin (file) với mức quyền permission (viewer hoặc editor), ràng buộc chỉ mục duy nhất trên cặp (file, sharedWith).'),
        ('Collection shareLinks', 'Lưu thông tin liên kết chia sẻ công khai gồm file, createdBy, token ngẫu nhiên duy nhất (24 bytes Base64URL), passwordHash (bcrypt, tùy chọn), thời điểm hết hạn (expiresAt), giới hạn lượt tải (maxDownloads), bộ đếm lượt tải (downloadCount) và cờ kích hoạt (isActive).'),
        ('Collection auditLogs', 'Lưu nhật ký hoạt động và cảnh báo an ninh gồm user, userEmail, action (ví dụ USER_LOGIN, FILE_UPLOAD, NOSQL_INJECTION_BLOCKED, IDOR_ACCESS_BLOCKED), resourceType, resourceId, status (success/failure/blocked), details, ipAddress, userAgent và dấu thời gian createdAt.'),
    ])

    # 3.6
    add_h2(doc, '3.6. Biểu đồ tuần tự các luồng nghiệp vụ trọng tâm')
    add_para(
        doc,
        'Để làm rõ thứ tự tương tác giữa Client, các lớp Middleware bảo mật, API Controller, tầng mã hóa và Cơ sở dữ liệu, đề tài '
        'xây dựng 3 biểu đồ tuần tự cho các luồng nhạy cảm nhất về an toàn thông tin: Đăng nhập có 2FA TOTP (Hình 3.4), Tải lên '
        'tập tin kèm mã hóa AES-256-GCM (Hình 3.5), và Tạo – truy cập liên kết chia sẻ công khai (Hình 3.6).'
    )

    add_h3(doc, '3.6.1. Luồng đăng nhập có xác thực 2FA TOTP')
    add_para(
        doc,
        'Khi người dùng gửi yêu cầu đăng nhập, yêu cầu đi qua bộ lọc Rate Limiting (giới hạn 5 lần/phút/IP) và bộ chặn NoSQL '
        'Injection trước khi đến Auth Controller. Nếu mật khẩu khớp với bản băm bcrypt và tài khoản đang bật 2FA, máy chủ chưa cấp '
        'Access Token mà trả về tempToken có hiệu lực 5 phút. Chỉ khi người dùng gửi kèm mã OTP 6 chữ số hợp lệ tới endpoint '
        '/api/auth/verify-2fa, máy chủ mới cấp Access Token và thiết lập Refresh Token trong cookie httpOnly.'
    )
    add_figure(doc, 'hinh_3_4.png', 'Hình 3.4: Biểu đồ tuần tự luồng đăng nhập có xác thực 2FA TOTP', width_inches=6.1)

    add_h3(doc, '3.6.2. Luồng tải lên tập tin và mã hóa phong bì AES-256-GCM')
    add_para(
        doc,
        'Khi người dùng tải lên tập tin, Multer tiếp nhận dữ liệu vào bộ nhớ tạm (giới hạn 25 MB). Máy chủ lần lượt kiểm tra chống '
        'Path Traversal, đối chiếu phần mở rộng whitelist và kiểm tra chữ ký nhị phân Magic Bytes. Sau khi vượt qua kiểm tra hạn '
        'mức dung lượng và làm sạch tên file chống XSS, tầng Crypto Engine sinh khóa DEK 256-bit ngẫu nhiên để mã hóa nội dung tệp '
        'bằng AES-256-GCM, bọc DEK bằng Master KEK, ghi bản mã vào tệp <uuid>.enc trong Docker Volume và lưu metadata vào MongoDB.'
    )
    add_figure(doc, 'hinh_3_5.png', 'Hình 3.5: Biểu đồ tuần tự luồng tải lên và mã hóa tập tin AES-256-GCM', width_inches=6.1)

    add_h3(doc, '3.6.3. Luồng tạo và truy cập liên kết chia sẻ công khai')
    add_para(
        doc,
        'Chủ sở hữu gửi yêu cầu tạo liên kết kèm các ràng buộc bảo mật (mật khẩu, số giờ hiệu lực, số lượt tải tối đa). Khi khách '
        'truy cập liên kết, hệ thống xác minh liên kết còn hiệu lực, chưa quá thời hạn và chưa vượt ngưỡng downloadCount (nếu vi '
        'phạm trả về mã 410 Gone). Nếu liên kết có đặt mật khẩu, khách phải nhập đúng mật khẩu đã băm bcrypt; khi hợp lệ, máy chủ '
        'giải mã tập tin trên bộ nhớ, tăng bộ đếm lượt tải, ghi Audit Log và trả tập tin về trình duyệt kèm header nosniff.'
    )
    add_figure(doc, 'hinh_3_6.png', 'Hình 3.6: Biểu đồ tuần tự luồng tạo và truy cập liên kết chia sẻ công khai', width_inches=6.1)

    # 3.7
    add_h2(doc, '3.7. Thiết kế API và ma trận phân quyền')
    add_para(
        doc,
        'Hệ thống cung cấp tập hợp RESTful API được phân nhóm rõ ràng theo 4 tài nguyên chính: xác thực (/api/auth), quản lý tập '
        'tin (/api/files), chia sẻ (/api/shares) và quản trị (/api/admin). Bảng B3.3 thống kê danh sách các API trọng tâm cùng '
        'yêu cầu xác thực tương ứng, và Bảng B3.4 thể hiện ma trận phân quyền chi tiết cho 5 nhóm đối tượng.'
    )

    add_styled_table(
        doc,
        'Bảng B3.3: Danh sách các API chính của hệ thống SecureCloud Drive',
        ['Nhóm', 'Phương thức & Đường dẫn', 'Xác thực / Quyền', 'Chức năng'],
        [
            ['Auth', 'POST /api/auth/register', 'Công khai', 'Đăng ký tài khoản mới (bcrypt cost 12)'],
            ['Auth', 'POST /api/auth/login', 'Công khai + RateLimit', 'Đăng nhập, trả JWT hoặc yêu cầu bước 2FA'],
            ['Auth', 'POST /api/auth/verify-2fa', 'TempToken + RateLimit', 'Xác minh mã TOTP 6 chữ số để hoàn tất đăng nhập'],
            ['Auth', 'POST /api/auth/refresh', 'Cookie httpOnly', 'Xoay vòng Refresh Token và cấp Access Token mới'],
            ['Auth', 'POST /api/auth/2fa/setup | enable | disable', 'JWT (User/Admin)', 'Tạo QR Code, kích hoạt hoặc tắt bảo mật 2FA'],
            ['Files', 'GET /api/files', 'JWT (Owner)', 'Liệt kê tập tin/thư mục, tìm kiếm, xem thùng rác'],
            ['Files', 'POST /api/files/folders', 'JWT (Owner)', 'Tạo thư mục mới (chống Path Traversal & XSS)'],
            ['Files', 'POST /api/files/upload', 'JWT (Owner)', 'Upload, kiểm tra Magic Bytes & mã hóa AES-256-GCM'],
            ['Files', 'GET /api/files/:id/download | preview', 'JWT (Owner/ACL)', 'Giải mã và tải xuống hoặc xem trước ảnh/PDF/text'],
            ['Files', 'PATCH /api/files/:id/rename', 'JWT (Owner/Editor)', 'Đổi tên tập tin/thư mục kèm làm sạch XSS'],
            ['Files', 'POST /api/files/:id/trash | restore', 'JWT (Owner)', 'Chuyển vào thùng rác hoặc khôi phục'],
            ['Files', 'DELETE /api/files/:id | /trash/empty', 'JWT (Owner)', 'Xóa vĩnh viễn bản mã trên đĩa & hoàn trả quota'],
            ['Shares', 'POST /api/shares/user', 'JWT (Owner)', 'Chia sẻ tập tin cho user khác (Viewer / Editor)'],
            ['Shares', 'GET /api/shares/shared-with-me', 'JWT (User)', 'Xem danh sách tập tin được người khác chia sẻ'],
            ['Shares', 'POST /api/shares/link', 'JWT (Owner)', 'Tạo link chia sẻ công khai (mật khẩu, hạn, lượt tải)'],
            ['Shares', 'GET /api/shares/public/:token', 'Công khai', 'Lấy thông tin công khai của link chia sẻ'],
            ['Shares', 'POST /api/shares/public/:token/download', 'Công khai (+Pass)', 'Kiểm tra hạn/lượt tải/mật khẩu và tải file'],
            ['Admin', 'GET /api/admin/stats | users | audit-logs', 'JWT (Admin)', 'Thống kê hệ thống, xem danh sách user và Audit Log'],
            ['Admin', 'PATCH /api/admin/users/:id', 'JWT (Admin)', 'Cập nhật vai trò, hạn mức dung lượng, khóa/mở user'],
        ],
        col_widths=[1.8, 5.6, 3.2, 5.4]
    )

    add_styled_table(
        doc,
        'Bảng B3.4: Ma trận phân quyền truy cập (Admin, Owner, Editor, Viewer, Khách)',
        ['Chức năng / Tài nguyên', 'Admin', 'Owner', 'Editor', 'Viewer', 'Khách'],
        [
            ['Đăng ký / Đăng nhập / 2FA cá nhân', 'Có', 'Có', 'Có', 'Có', 'Đăng ký/Nhập'],
            ['Upload file & Tạo thư mục cá nhân', 'Có', 'Có', 'Không*', 'Không*', 'Không'],
            ['Xem trước (Preview) & Tải xuống file', 'File cá nhân', 'Có', 'Có', 'Có', 'Qua Link hợp lệ'],
            ['Đổi tên tập tin được chia sẻ', 'File cá nhân', 'Có', 'Có', 'Không (403)', 'Không (401)'],
            ['Xóa vào thùng rác / Xóa vĩnh viễn', 'File cá nhân', 'Có', 'Không (403)', 'Không (403)', 'Không (401)'],
            ['Chia sẻ user khác & Tạo/Thu hồi Link', 'File cá nhân', 'Có', 'Không (403)', 'Không (403)', 'Không (401)'],
            ['Truy cập file của người khác qua ID (IDOR)', 'Không (403)', 'Không (403)', 'Không (403)', 'Không (403)', 'Không (401)'],
            ['Xem thống kê, quản lý User & Quota', 'Có', 'Không (403)', 'Không (403)', 'Không (403)', 'Không (401)'],
            ['Xem & Lọc Audit Log toàn hệ thống', 'Có', 'Không (403)', 'Không (403)', 'Không (403)', 'Không (401)'],
        ],
        col_widths=[5.5, 2.1, 2.0, 2.1, 2.1, 2.2]
    )

    p_note = doc.add_paragraph(
        '*Ghi chú Bảng B3.4: Quyền Editor và Viewer áp dụng theo danh sách kiểm soát truy cập (ACL) đối với từng tập tin được '
        'chia sẻ cụ thể; đối với không gian Drive cá nhân của chính mình, mỗi người dùng luôn đóng vai trò Owner.'
    )
    p_note.paragraph_format.first_line_indent = Cm(0)
    p_note.runs[0].italic = True
    p_note.runs[0].font.size = Pt(11.5)


def main():
    doc = setup_document()
    build_chapter_2(doc)
    build_chapter_3(doc)
    doc.save(OUT_DOCX)
    print(f'Successfully generated Word document: {OUT_DOCX}')


if __name__ == '__main__':
    main()
