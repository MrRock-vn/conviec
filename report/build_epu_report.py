import io
import os
from PIL import Image as PILImage
from docx import Document
from docx.shared import Inches, Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

BASE_DIR = os.path.dirname(__file__)
DIAG_DIR = os.path.join(BASE_DIR, 'diagrams')
SHOT_DIR = os.path.join(BASE_DIR, 'screenshots')
OUT_DOCX = os.path.join(BASE_DIR, 'BaoCao_SecureCloudDrive_ChuanMauEPU_FullAnh.docx')

SCREENSHOT_MAP = {
    'Hình 4.2.': ('hinh_4_2.jpg', 6.0),
    'Hình 4.4.': ('hinh_4_4.png', 4.6),
    'Hình 4.5.': ('hinh_4_5.png', 4.2),
    'Hình 4.6.': ('hinh_4_6.png', 6.0),
    'Hình 4.7.': ('hinh_4_7.png', 4.3),
    'Hình 4.8.': ('hinh_4_8.jpg', 6.0),
    'Hình 4.9.': ('hinh_4_9.png', 6.0),
}

BLACK = RGBColor(0, 0, 0)
FONT_NAME = 'Times New Roman'


def configure_margins(section):
    section.top_margin = Cm(2.5)
    section.bottom_margin = Cm(2.5)
    section.left_margin = Cm(3.0)
    section.right_margin = Cm(2.0)
    section.header_distance = Cm(1.25)
    section.footer_distance = Cm(1.25)


def add_cover_page_border(section):
    """Add crisp black page border ONLY on Cover page (Section 1)."""
    sectPr = section._sectPr
    pgBorders = OxmlElement('w:pgBorders')
    pgBorders.set(qn('w:offsetFrom'), 'page')
    pgBorders.set(qn('w:display'), 'firstPage')
    for edge in ('top', 'left', 'bottom', 'right'):
        el = OxmlElement(f'w:{edge}')
        el.set(qn('w:val'), 'single')
        el.set(qn('w:sz'), '18')      # 2.25 pt solid black border
        el.set(qn('w:space'), '24')   # 24 pt from page edge
        el.set(qn('w:color'), '000000')
        pgBorders.append(el)
    sectPr.append(pgBorders)


def remove_page_border(section):
    """Ensure section has NO page border (python-docx copies sectPr on add_section)."""
    sectPr = section._sectPr
    for child in list(sectPr):
        if child.tag == qn('w:pgBorders'):
            sectPr.remove(child)


def set_top_center_page_number(section, start_at=1):
    """Exact match to WebAnToan.pdf: plain black 13pt Times New Roman page number centered in HEADER."""
    section.header.is_linked_to_previous = False
    section.footer.is_linked_to_previous = False

    sectPr = section._sectPr
    pgNumType = OxmlElement('w:pgNumType')
    pgNumType.set(qn('w:start'), str(start_at))
    sectPr.append(pgNumType)

    p = section.header.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)

    r_begin = OxmlElement('w:r')
    rPr = OxmlElement('w:rPr')
    rFonts = OxmlElement('w:rFonts')
    rFonts.set(qn('w:ascii'), FONT_NAME)
    rFonts.set(qn('w:hAnsi'), FONT_NAME)
    rFonts.set(qn('w:cs'), FONT_NAME)
    sz = OxmlElement('w:sz')
    sz.set(qn('w:val'), '26')  # 13pt = 26 half-points
    color = OxmlElement('w:color')
    color.set(qn('w:val'), '000000')
    rPr.append(rFonts)
    rPr.append(sz)
    rPr.append(color)
    r_begin.append(rPr)

    fldChar1 = OxmlElement('w:fldChar')
    fldChar1.set(qn('w:fldCharType'), 'begin')
    instrText = OxmlElement('w:instrText')
    instrText.set(qn('xml:space'), 'preserve')
    instrText.text = ' PAGE '
    fldChar2 = OxmlElement('w:fldChar')
    fldChar2.set(qn('w:fldCharType'), 'separate')
    fldChar3 = OxmlElement('w:fldChar')
    fldChar3.set(qn('w:fldCharType'), 'end')

    r_begin.append(fldChar1)
    r_begin.append(instrText)
    r_begin.append(fldChar2)
    r_begin.append(fldChar3)
    p._p.append(r_begin)


def set_cell_margins(cell, top=80, bottom=80, left=120, right=120):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for m, val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        node = OxmlElement(f'w:{m}')
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)


def set_cell_shading(cell, fill_hex):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def remove_table_borders(table):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>'
        '<w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>'
        '</w:tblBorders>'
    )
    tblPr.append(borders)


def style_run(run, size=13, bold=False, italic=False, font_name=FONT_NAME):
    run.font.name = font_name
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    run.font.color.rgb = BLACK


def add_chapter_heading(doc, text, page_break=True):
    """Exact match to WebAnToan.pdf: single line, centered, UPPERCASE, BOLD, 14pt, BLACK."""
    if page_break:
        doc.add_page_break()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(12)
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text.upper())
    style_run(r, size=14, bold=True)


def add_sec_heading(doc, num, title):
    """Level 1 heading: e.g. '1.1.   Lý do chọn đề tài', left, BOLD, 13pt, BLACK."""
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.keep_with_next = True
    r = p.add_run(f'{num}\t{title}')
    style_run(r, size=13, bold=True)


def add_sub_heading(doc, num, title):
    """Level 2 heading: e.g. '1.2.1. Các mục tiêu bảo mật', left, BOLD, 13pt, BLACK."""
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.keep_with_next = True
    r = p.add_run(f'{num} {title}')
    style_run(r, size=13, bold=True)


def add_body(doc, text, indent=True):
    """Exact match to WebAnToan.pdf: Times New Roman 13pt, BLACK, 1.5 spacing, justified, 1.27cm first-line indent."""
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(6)
    if indent:
        p.paragraph_format.first_line_indent = Cm(1.27)
    r = p.add_run(text)
    style_run(r, size=13)
    return p


def add_numbered_item(doc, idx_str, lead, body):
    """Numbered list matching page 18 of WebAnToan.pdf (1. Lead: body)."""
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.left_indent = Cm(1.27)
    p.paragraph_format.first_line_indent = Cm(-0.55)
    p.paragraph_format.space_after = Pt(6)
    r0 = p.add_run(f'{idx_str} ')
    style_run(r0, size=13)
    if lead:
        r1 = p.add_run(f'{lead}: ')
        style_run(r1, size=13, bold=True)
    r2 = p.add_run(body)
    style_run(r2, size=13)


def add_figure_epu(doc, filename, fig_num, caption_text, width_in=5.9):
    """Centered image + italic BLACK 13pt caption 'Hình X.Y.   Tên hình'."""
    img_path = os.path.join(DIAG_DIR, filename)
    p_img = doc.add_paragraph()
    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img.paragraph_format.space_before = Pt(6)
    p_img.paragraph_format.space_after = Pt(4)
    p_img.paragraph_format.keep_with_next = True
    p_img.add_run().add_picture(img_path, width=Inches(width_in))

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_before = Pt(0)
    p_cap.paragraph_format.space_after = Pt(10)
    p_cap.paragraph_format.line_spacing = 1.5
    r = p_cap.add_run(f'{fig_num}   {caption_text}')
    style_run(r, size=13, italic=True)


def add_screenshot_box_epu(doc, fig_num, caption_text):
    """Embed actual screenshot if available in screenshots/, otherwise fallback to placeholder."""
    mapped = SCREENSHOT_MAP.get(fig_num)
    img_path = os.path.join(SHOT_DIR, mapped[0]) if mapped else None
    if img_path and os.path.exists(img_path):
        p_img = doc.add_paragraph()
        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_img.paragraph_format.space_before = Pt(6)
        p_img.paragraph_format.space_after = Pt(4)
        p_img.paragraph_format.keep_with_next = True
        buf = io.BytesIO()
        with PILImage.open(img_path) as im:
            im.convert('RGB').save(buf, format='PNG')
        buf.seek(0)
        p_img.add_run().add_picture(buf, width=Inches(mapped[1]))
    else:
        tbl = doc.add_table(rows=1, cols=1)
        tbl.style = 'Table Grid'
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        c = tbl.rows[0].cells[0]
        c.width = Cm(15.5)
        set_cell_margins(c, top=220, bottom=220, left=160, right=160)
        p = c.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(f'[Chèn ảnh chụp màn hình: {caption_text}]')
        style_run(r, size=12, italic=True)

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_before = Pt(4)
    p_cap.paragraph_format.space_after = Pt(10)
    p_cap.paragraph_format.line_spacing = 1.5
    rc = p_cap.add_run(f'{fig_num}   {caption_text}')
    style_run(rc, size=13, italic=True)


def add_code_box_epu(doc, fig_num, caption_text, code_text):
    """Code listing matching WebAnToan.pdf (clean white/very light box with Consolas 9.5pt black + italic caption)."""
    tbl = doc.add_table(rows=1, cols=1)
    tbl.style = 'Table Grid'
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = tbl.rows[0].cells[0]
    c.width = Cm(15.8)
    set_cell_shading(c, 'FAFAFA')
    set_cell_margins(c, top=90, bottom=90, left=130, right=130)
    p = c.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run(code_text.strip())
    style_run(r, size=9.5, font_name='Consolas')

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_before = Pt(4)
    p_cap.paragraph_format.space_after = Pt(10)
    p_cap.paragraph_format.line_spacing = 1.5
    rc = p_cap.add_run(f'{fig_num}   {caption_text}')
    style_run(rc, size=13, italic=True)


def add_table_epu(doc, tbl_num, title, headers, rows, col_widths=None):
    """Strict black-and-white academic table (no blue shading) matching WebAnToan.pdf."""
    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_before = Pt(8)
    p_cap.paragraph_format.space_after = Pt(4)
    p_cap.paragraph_format.line_spacing = 1.5
    p_cap.paragraph_format.keep_with_next = True
    rc = p_cap.add_run(f'{tbl_num}   {title}')
    style_run(rc, size=13, bold=True)

    table = doc.add_table(rows=len(rows) + 1, cols=len(headers))
    table.style = 'Table Grid'
    table.alignment = WD_TABLE_ALIGNMENT.CENTER

    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = ''
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.line_spacing = 1.2
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(h)
        style_run(r, size=12, bold=True)
        set_cell_margins(cell, top=80, bottom=80, left=90, right=90)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    for r_idx, row_data in enumerate(rows):
        for c_idx, val in enumerate(row_data):
            cell = table.rows[r_idx + 1].cells[c_idx]
            cell.text = ''
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if c_idx > 0 else WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.line_spacing = 1.2
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(val)
            style_run(r, size=11.5)
            set_cell_margins(cell, top=65, bottom=65, left=90, right=90)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    if col_widths:
        for row in table.rows:
            for idx, w in enumerate(col_widths):
                row.cells[idx].width = Cm(w)

    doc.add_paragraph().paragraph_format.space_after = Pt(4)


def add_toc_line(doc, left_text, page_str, bold=False, indent_cm=0.0):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.left_indent = Cm(indent_cm)
    p.paragraph_format.line_spacing = 1.35
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.tab_stops.add_tab_stop(Cm(16.0), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
    r = p.add_run(f'{left_text}\t{page_str}')
    style_run(r, size=13, bold=bold)


def build_cover_page(doc):
    """Page 1: Exact EPU Cover Page inside solid black page border."""
    p1 = doc.add_paragraph()
    p1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p1.paragraph_format.space_before = Pt(6)
    p1.paragraph_format.space_after = Pt(6)
    p1.paragraph_format.line_spacing = 1.4
    r = p1.add_run('BỘ CÔNG THƯƠNG\nTRƯỜNG ĐẠI HỌC ĐIỆN LỰC\nKHOA CÔNG NGHỆ THÔNG TIN')
    style_run(r, size=14, bold=True)

    # Logo placeholder matching EPU cover layout
    p_logo = doc.add_paragraph()
    p_logo.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_logo.paragraph_format.space_before = Pt(24)
    p_logo.paragraph_format.space_after = Pt(28)
    rl = p_logo.add_run('[Chèn Logo Trường Đại học Điện Lực]')
    style_run(rl, size=12, italic=True)

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_before = Pt(12)
    p_title.paragraph_format.space_after = Pt(36)
    p_title.paragraph_format.line_spacing = 1.4
    r_m = p_title.add_run(
        'PHÁT TRIỂN PHẦN MỀM WEB AN TOÀN\n'
        'XÂY DỰNG NỀN TẢNG LƯU TRỮ VÀ CHIA SẺ TẬP TIN\n'
        'ĐÁM MÂY AN TOÀN (SECURECLOUD DRIVE)'
    )
    style_run(r_m, size=15.5, bold=True)

    # Info table aligned with colons like WebAnToan.pdf
    tbl = doc.add_table(rows=6, cols=2)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    remove_table_borders(tbl)
    info = [
        ('Giảng viên hướng dẫn', ': [ThS. Họ và tên Giảng viên]'),
        ('Sinh viên thực hiện', ': [HỌ VÀ TÊN SINH VIÊN 1]\n  [HỌ VÀ TÊN SINH VIÊN 2]'),
        ('Ngành', ': CÔNG NGHỆ THÔNG TIN'),
        ('Chuyên ngành', ': CÔNG NGHỆ PHẦN MỀM'),
        ('Lớp', ': [Tên lớp]'),
        ('Khóa', ': [Khóa học]'),
    ]
    for idx, (k, v) in enumerate(info):
        c0, c1 = tbl.rows[idx].cells[0], tbl.rows[idx].cells[1]
        c0.width = Cm(5.4)
        c1.width = Cm(9.2)
        p0 = c0.paragraphs[0]
        p0.paragraph_format.line_spacing = 1.4
        p0.paragraph_format.space_after = Pt(4)
        style_run(p0.add_run(k), size=13, bold=True)
        p1c = c1.paragraphs[0]
        p1c.paragraph_format.line_spacing = 1.4
        p1c.paragraph_format.space_after = Pt(4)
        style_run(p1c.add_run(v), size=13, bold=True)

    p_bot = doc.add_paragraph()
    p_bot.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_bot.paragraph_format.space_before = Pt(64)
    rb = p_bot.add_run('Hà Nội, tháng ... năm 2026')
    style_run(rb, size=13, bold=True, italic=True)


def build_front_pages_2_to_4(doc):
    """Pages 2-4 (no page border, no page numbers): Phiếu chấm điểm, Mục lục, Danh mục hình vẽ & bảng biểu."""
    # --- PAGE 2: PHIẾU CHẤM ĐIỂM (exact 2-table EPU format) ---
    p_t = doc.add_paragraph()
    p_t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_t.paragraph_format.space_before = Pt(12)
    p_t.paragraph_format.space_after = Pt(18)
    style_run(p_t.add_run('PHIẾU CHẤM ĐIỂM'), size=14, bold=True)

    t1 = doc.add_table(rows=4, cols=3)
    t1.style = 'Table Grid'
    t1.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr1 = ['Sinh viên', 'Điểm', 'Chữ kí']
    rows1 = [
        ['[Họ và tên Sinh viên 1]\n[MSSV 1]', '', ''],
        ['[Họ và tên Sinh viên 2]\n[MSSV 2]', '', ''],
        ['[Họ và tên Sinh viên 3]\n[MSSV 3]', '', ''],
    ]
    for i, h in enumerate(hdr1):
        c = t1.rows[0].cells[i]
        c.width = Cm(5.3)
        p = c.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        style_run(p.add_run(h), size=13)
        set_cell_margins(c, top=100, bottom=100)
    for r_i, r_vals in enumerate(rows1):
        for c_i, val in enumerate(r_vals):
            c = t1.rows[r_i + 1].cells[c_i]
            c.width = Cm(5.3)
            p = c.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.line_spacing = 1.4
            style_run(p.add_run(val), size=13)
            set_cell_margins(c, top=120, bottom=120)

    p_gap = doc.add_paragraph()
    p_gap.paragraph_format.space_before = Pt(24)

    t2 = doc.add_table(rows=3, cols=2)
    t2.style = 'Table Grid'
    t2.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, h in enumerate(['Giảng viên chấm', 'Chữ kí']):
        c = t2.rows[0].cells[i]
        c.width = Cm(7.95)
        p = c.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        style_run(p.add_run(h), size=13)
        set_cell_margins(c, top=100, bottom=100)
    for r_i in (1, 2):
        for c_i in (0, 1):
            c = t2.rows[r_i].cells[c_i]
            c.width = Cm(7.95)
            p = c.paragraphs[0]
            style_run(p.add_run('\n'), size=13)
            set_cell_margins(c, top=140, bottom=140)

    # --- PAGE 3: MỤC LỤC ---
    doc.add_page_break()
    p_ml = doc.add_paragraph()
    p_ml.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_ml.paragraph_format.space_after = Pt(6)
    style_run(p_ml.add_run('MỤC LỤC'), size=14, bold=True)

    p_tr = doc.add_paragraph()
    p_tr.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p_tr.paragraph_format.space_after = Pt(4)
    style_run(p_tr.add_run('Trang'), size=13)

    toc = [
        ('MỞ ĐẦU', '1', True, 0.0),
        ('CHƯƠNG 1: TỔNG QUAN', '2', True, 0.0),
        ('1.1.   Bài toán lưu trữ và chia sẻ tập tin trực tuyến', '2', False, 0.0),
        ('1.2.   Khảo sát các nền tảng hiện có', '3', False, 0.0),
        ('1.3.   Rủi ro bảo mật đặc thù của nền tảng lưu trữ đám mây', '4', False, 0.0),
        ('1.4.   Mục tiêu bảo mật (CIA) và mục tiêu chức năng', '5', False, 0.0),
        ('1.5.   Phạm vi và giới hạn của đề tài', '6', False, 0.0),
        ('CHƯƠNG 2: CƠ SỞ LÝ THUYẾT', '7', True, 0.0),
        ('2.1.   Ba yếu tố an toàn thông tin (CIA) và Security by Design', '7', False, 0.0),
        ('2.2.   OWASP Top 10 và các lỗ hổng lưu trữ tập tin', '8', False, 0.0),
        ('2.3.   Xác thực: bcrypt, JWT, Refresh Token và 2FA TOTP', '9', False, 0.0),
        ('2.4.   Kiểm soát truy cập: RBAC, ACL và nguy cơ IDOR', '11', False, 0.0),
        ('2.5.   Mã hóa: TLS khi truyền, AES-256-GCM khi lưu và quản lý khóa', '11', False, 0.0),
        ('2.6.   Bảo mật tải lên tập tin (Secure File Upload)', '13', False, 0.0),
        ('2.7.   Chống NoSQL Injection và Cross-Site Scripting (XSS)', '14', False, 0.0),
        ('2.8.   Chống CSRF, cấu hình CORS và Security Headers', '15', False, 0.0),
        ('2.9.   Rate Limiting, chống Brute-force và DDoS', '15', False, 0.0),
        ('2.10.  Ghi nhật ký (Audit Log), giám sát và sao lưu, khôi phục', '16', False, 0.0),
        ('2.11.  Container hóa với Docker và nguyên tắc Defense in Depth', '16', False, 0.0),
        ('CHƯƠNG 3: PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG', '18', True, 0.0),
        ('3.1.   Yêu cầu chức năng và phi chức năng', '18', False, 0.0),
        ('3.2.   Mô hình đe dọa STRIDE theo từng luồng nghiệp vụ', '19', False, 0.0),
        ('3.3.   Kiến trúc tổng thể hệ thống', '20', False, 0.0),
        ('3.4.   Biểu đồ Use Case', '21', False, 0.0),
        ('3.5.   Thiết kế cơ sở dữ liệu (MongoDB)', '22', False, 0.0),
        ('3.6.   Biểu đồ tuần tự các luồng nghiệp vụ trọng tâm', '23', False, 0.0),
        ('3.7.   Thiết kế API và ma trận phân quyền', '25', False, 0.0),
        ('CHƯƠNG 4: TRIỂN KHAI VÀ KẾT QUẢ', '27', True, 0.0),
        ('4.1.   Môi trường và công nghệ sử dụng', '27', False, 0.0),
        ('4.2.   Cấu trúc dự án và triển khai bằng Docker Compose', '28', False, 0.0),
        ('4.3.   Cấu hình hạ tầng: HTTPS, UFW, Nginx và Security Headers', '29', False, 0.0),
        ('4.4.   Cài đặt các cơ chế bảo mật chính', '30', False, 0.0),
        ('4.5.   Giao diện sản phẩm demo', '32', False, 0.0),
        ('4.6.   Kiểm thử bảo mật: các ca thử tấn công và kết quả', '34', False, 0.0),
        ('4.7.   Đánh giá kết quả và hạn chế', '35', False, 0.0),
        ('KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN', '36', True, 0.0),
        ('TÀI LIỆU THAM KHẢO', '37', True, 0.0),
    ]
    for label, pg, is_b, ind in toc:
        add_toc_line(doc, label, pg, bold=is_b, indent_cm=ind)

    # --- PAGE 4: DANH MỤC CÁC HÌNH VẼ, ĐỒ THỊ & BẢNG BIỂU ---
    doc.add_page_break()
    p_h = doc.add_paragraph()
    p_h.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_h.paragraph_format.space_after = Pt(8)
    style_run(p_h.add_run('DANH MỤC CÁC HÌNH VẼ, ĐỒ THỊ'), size=14, bold=True)

    figs = [
        ('Hình 2.1.   Sơ đồ mô hình Phòng thủ theo chiều sâu (Defense in Depth)', '17'),
        ('Hình 2.2.   Luồng xác thực JWT Access Token và Refresh Token Rotation', '10'),
        ('Hình 3.1.   Kiến trúc tổng thể hệ thống SecureCloud Drive', '21'),
        ('Hình 3.2.   Biểu đồ Use Case tổng quát của hệ thống', '22'),
        ('Hình 3.3.   Sơ đồ thực thể liên kết (ERD) của 5 collection MongoDB', '23'),
        ('Hình 3.4.   Biểu đồ tuần tự luồng đăng nhập có xác thực 2FA TOTP', '24'),
        ('Hình 3.5.   Biểu đồ tuần tự luồng tải lên và mã hóa AES-256-GCM', '24'),
        ('Hình 3.6.   Biểu đồ tuần tự luồng tạo và truy cập link chia sẻ công khai', '25'),
        ('Hình 4.1.   Cấu hình 4 container trong tệp docker-compose.yml', '28'),
        ('Hình 4.2.   Trạng thái 4 container hoạt động trong Docker Desktop', '29'),
        ('Hình 4.3.   Cấu hình HTTPS và Security Headers trong nginx.conf', '29'),
        ('Hình 4.4.   Chứng chỉ SSL tự ký và Security Headers phản hồi', '30'),
        ('Hình 4.5.   Giao diện đăng nhập và thiết lập bảo mật 2FA TOTP', '32'),
        ('Hình 4.6.   Giao diện Drive của tôi hiển thị tập tin mã hóa AES-256-GCM', '33'),
        ('Hình 4.7.   Giao diện chia sẻ nội bộ và tạo link chia sẻ công khai', '33'),
        ('Hình 4.8.   Giao diện trang Quản trị (Admin) và Nhật ký Audit Log', '34'),
        ('Hình 4.9.   Kết quả chạy script kiểm thử bảo mật tự động (8/8 PASS)', '35'),
    ]
    for f, pg in figs:
        add_toc_line(doc, f, pg, bold=False)

    p_b = doc.add_paragraph()
    p_b.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_b.paragraph_format.space_before = Pt(14)
    p_b.paragraph_format.space_after = Pt(8)
    style_run(p_b.add_run('DANH MỤC CÁC BẢNG BIỂU'), size=14, bold=True)

    tbls = [
        ('Bảng 1.1.   So sánh tính năng bảo mật của các nền tảng lưu trữ đám mây', '3'),
        ('Bảng 1.2.   Phân tích rủi ro bảo mật đặc thù, tác động và mức độ', '4'),
        ('Bảng 2.1.   Ánh xạ OWASP Top 10 (2021) với biện pháp bảo mật áp dụng', '8'),
        ('Bảng 2.2.   So sánh các thuật toán mã hóa đối xứng phổ biến', '12'),
        ('Bảng 3.1.   Danh sách yêu cầu chức năng của hệ thống SecureCloud Drive', '18'),
        ('Bảng 3.2.   Phân tích mô hình đe dọa STRIDE theo từng luồng nghiệp vụ', '19'),
        ('Bảng 3.3.   Danh sách các API chính của hệ thống', '25'),
        ('Bảng 3.4.   Ma trận phân quyền truy cập (Admin, Owner, Editor, Viewer, Khách)', '26'),
        ('Bảng 4.1.   Môi trường và công nghệ triển khai hệ thống', '27'),
        ('Bảng 4.2.   Kịch bản và kết quả kiểm thử bảo mật (8 ca tấn công)', '34'),
    ]
    for t, pg in tbls:
        add_toc_line(doc, t, pg, bold=False)


def build_main_content(doc):
    # ==================== MỞ ĐẦU ====================
    add_chapter_heading(doc, 'MỞ ĐẦU', page_break=False)

    add_body(
        doc,
        'Trong bối cảnh chuyển đổi số diễn ra mạnh mẽ, các nền tảng lưu trữ và chia sẻ tập tin trực tuyến ngày càng giữ vai trò '
        'thiết yếu trong học tập, làm việc nhóm và vận hành doanh nghiệp. Tuy nhiên, chính vì tập trung lượng lớn tài liệu cá nhân '
        'và dữ liệu nội bộ nhạy cảm, các dịch vụ lưu trữ đám mây luôn là mục tiêu hấp dẫn của những cuộc tấn công mạng. Những sự cố '
        'như lộ liên kết chia sẻ công khai, đánh cắp tài khoản do thiếu xác thực hai yếu tố, tải lên tập tin mã độc giả mạo định dạng '
        'hay truy cập trái phép tài nguyên của người dùng khác (IDOR) không chỉ gây thiệt hại nghiêm trọng về dữ liệu mà còn làm suy '
        'giảm hoàn toàn niềm tin của người sử dụng. Do đó, phát triển phần mềm web an toàn theo định hướng tích hợp bảo mật ngay từ '
        'khâu thiết kế không còn là một tùy chọn, mà là yêu cầu bắt buộc đối với mọi hệ thống lưu trữ hiện đại.'
    )
    add_body(
        doc,
        'Xuất phát từ thực tiễn đó, nhóm chúng em lựa chọn đề tài "Xây dựng nền tảng Lưu trữ và Chia sẻ Tập tin Đám mây An toàn '
        '(SecureCloud Drive)" nhằm nghiên cứu bài bản các nguy cơ mất an toàn thông tin đặc thù của bài toán lưu trữ tập tin, đồng '
        'thời hiện thực hóa giải pháp phòng thủ nhiều lớp trên ngăn xếp công nghệ Node.js, Express, MongoDB và React. Nội dung triển '
        'khai bao trùm từ tầng hạ tầng mạng và container hóa (Docker Compose, Nginx HTTPS/TLS 1.2–1.3, tường lửa UFW, Security Headers) '
        'đến tầng ứng dụng (xác thực mật khẩu bcrypt, JWT kết hợp Refresh Token trong cookie httpOnly, xác thực hai yếu tố 2FA TOTP, '
        'phân quyền RBAC kết hợp ACL, lọc NoSQL Injection/XSS, kiểm tra Magic Bytes và chống Path Traversal) và tầng dữ liệu (mã hóa '
        'tập tin khi lưu trữ bằng thuật toán AES-256-GCM theo mô hình Envelope Encryption).'
    )
    add_body(
        doc,
        'Đối tượng nghiên cứu của đề tài là kiến trúc bảo mật, quy trình xử lý tập tin an toàn và phương pháp kiểm thử lỗ hổng trên '
        'ứng dụng web lưu trữ đám mây. Phạm vi thực hiện tập trung xây dựng hoàn chỉnh sản phẩm demo đóng gói bằng Docker Compose, '
        'triển khai HTTPS bằng chứng chỉ tự ký ở môi trường cục bộ và thực nghiệm kiểm chứng bằng bộ kịch bản tấn công mẫu gồm 8 ca '
        'kiểm thử trọng tâm.'
    )
    add_body(
        doc,
        'Báo cáo được bố cục thành bốn chương chính cùng phần kết luận và tài liệu tham khảo. Chương 1 trình bày tổng quan bài toán, '
        'khảo sát các nền tảng hiện có và phân tích rủi ro bảo mật đặc thù. Chương 2 hệ thống hóa cơ sở lý thuyết an toàn thông tin '
        'áp dụng cho đề tài. Chương 3 trình bày phân tích yêu cầu, mô hình đe dọa STRIDE, kiến trúc tổng thể, thiết kế cơ sở dữ liệu '
        'và API. Chương 4 mô tả quá trình triển khai thực tế, các đoạn mã bảo mật trọng yếu, giao diện sản phẩm và kết quả kiểm thử '
        'bảo mật.'
    )

    # ==================== CHƯƠNG 1 ====================
    add_chapter_heading(doc, 'CHƯƠNG 1: TỔNG QUAN', page_break=True)

    add_sec_heading(doc, '1.1.', 'Bài toán lưu trữ và chia sẻ tập tin trực tuyến')
    add_body(
        doc,
        'Nền tảng lưu trữ và chia sẻ tập tin trực tuyến cho phép người dùng tải dữ liệu lên máy chủ đám mây, tổ chức quản lý theo '
        'cây thư mục, xem trước nhanh tài liệu ngay trên trình duyệt, khôi phục tập tin xóa nhầm thông qua thùng rác và chia sẻ linh '
        'hoạt cho người dùng nội bộ hoặc đối tác bên ngoài. So với phương thức lưu trữ thủ công trên ổ cứng vật lý hay thiết bị USB, '
        'mô hình đám mây mang lại khả năng truy cập mọi lúc, mọi nơi và nâng cao hiệu quả cộng tác.'
    )
    add_body(
        doc,
        'Tuy nhiên, đặc thù lớn nhất của hệ thống lưu trữ tập tin là phải trực tiếp tiếp nhận, lưu trữ và phát lại các dữ liệu nhị '
        'phân không đáng tin cậy từ phía người dùng. Nếu hệ thống thiếu cơ chế kiểm tra định dạng thực sự của tập tin, thiếu phân '
        'quyền chặt chẽ theo từng tài nguyên hoặc lưu trữ dữ liệu ở dạng bản rõ trên đĩa, chỉ một lỗ hổng nhỏ cũng có thể dẫn đến '
        'rò rỉ toàn bộ tài liệu của nhiều người dùng hoặc cho phép kẻ tấn công phát tán mã độc thông qua máy chủ lưu trữ.'
    )

    add_sec_heading(doc, '1.2.', 'Khảo sát các nền tảng hiện có')
    add_body(
        doc,
        'Trên thị trường hiện nay, các dịch vụ lưu trữ đám mây tiêu biểu như Google Drive, Dropbox, Microsoft OneDrive và Mega đã '
        'định hình những tiêu chuẩn cao về cả trải nghiệm người dùng lẫn an toàn thông tin. Việc khảo sát các nền tảng này giúp nhóm '
        'rút ra những cơ chế bảo mật cốt lõi cần thiết để mô phỏng và cài đặt trong SecureCloud Drive. Bảng 1.1 tổng hợp so sánh '
        'các đặc tính bảo mật giữa bốn nền tảng phổ biến và hệ thống demo của đề tài.'
    )

    add_table_epu(
        doc, 'Bảng 1.1.', 'So sánh tính năng bảo mật của các nền tảng lưu trữ đám mây',
        ['Tiêu chí bảo mật', 'Google Drive', 'Dropbox', 'OneDrive', 'Mega', 'SecureCloud Drive'],
        [
            ['Mã hóa khi truyền', 'TLS 1.3', 'TLS 1.2/1.3', 'TLS 1.2/1.3', 'TLS 1.3', 'TLS 1.2/1.3 (Nginx)'],
            ['Mã hóa khi lưu', 'AES-256 phía server', 'AES-256 phía server', 'AES-256 phía server', 'E2EE Zero-Knowledge', 'AES-256-GCM Envelope'],
            ['Xác thực 2FA', 'TOTP, SMS, Passkey', 'TOTP, Security Key', 'Authenticator', 'TOTP', '2FA TOTP (QR Code)'],
            ['Chia sẻ nội bộ', 'Viewer/Commenter/Editor', 'View / Edit', 'View / Edit', 'Read / Full Access', 'Viewer / Editor (ACL)'],
            ['Link công khai', 'Hạn dùng (bản trả phí)', 'Mật khẩu, hạn dùng', 'Mật khẩu, hạn dùng', 'Khóa trong URL', 'Mật khẩu, hạn, lượt tải'],
            ['Nhật ký Audit Log', 'Workspace Admin', 'Gói Business', 'Microsoft Purview', 'Cơ bản', 'Admin Dashboard + lọc'],
        ],
        col_widths=[2.9, 2.5, 2.5, 2.5, 2.6, 3.0]
    )

    add_sec_heading(doc, '1.3.', 'Rủi ro bảo mật đặc thù của nền tảng lưu trữ đám mây')
    add_body(
        doc,
        'Từ việc phân tích kiến trúc các hệ thống lưu trữ tệp và thống kê các vụ lộ dữ liệu thực tế, nhóm xác định sáu nhóm rủi ro '
        'bảo mật đặc thù có khả năng gây ảnh hưởng trực tiếp tới tính bí mật, toàn vẹn và sẵn sàng của hệ thống. Chi tiết các rủi '
        'ro, tác động và mức độ nghiêm trọng được trình bày trong Bảng 1.2.'
    )

    add_table_epu(
        doc, 'Bảng 1.2.', 'Phân tích rủi ro bảo mật đặc thù, tác động và mức độ',
        ['Nhóm rủi ro', 'Mô tả nguy cơ', 'Tác động', 'Mức độ'],
        [
            ['Lộ link chia sẻ công khai', 'Link không đặt mật khẩu, không có hạn sử dụng hoặc không giới hạn số lượt tải bị phát tán ra ngoài.', 'Lộ tài liệu nội bộ ra ngoài không kiểm soát được.', 'Cao'],
            ['Upload tập tin mã độc', 'Đổi đuôi tệp thực thi (.exe, .sh) thành .jpg/.pdf hoặc chèn đường dẫn "../../" (Path Traversal).', 'Phát tán mã độc cho người tải hoặc ghi đè tệp hệ thống.', 'Rất cao'],
            ['Truy cập trái quyền (IDOR)', 'Người dùng A thay đổi ID tập tin trên API để tải, xem trước hoặc xóa tập tin của người dùng B.', 'Vi phạm nghiêm trọng tính bí mật và toàn vẹn dữ liệu.', 'Rất cao'],
            ['Tấn công chiếm tài khoản', 'Dò mật khẩu brute-force, tiêm toán tử NoSQL Injection ($ne) khi đăng nhập hoặc sửa payload JWT.', 'Mất toàn quyền kiểm soát tài khoản và dữ liệu Drive.', 'Rất cao'],
            ['Rò rỉ dữ liệu trên ổ đĩa', 'Tập tin lưu dạng bản rõ trên đĩa máy chủ bị đánh cắp khi lộ bản sao lưu hoặc xâm nhập hạ tầng.', 'Lộ toàn bộ nội dung tệp của tất cả người dùng.', 'Cao'],
            ['Mất dữ liệu & quá tải', 'Upload liên tục làm đầy dung lượng đĩa hoặc tấn công DDoS gây gián đoạn dịch vụ.', 'Hệ thống ngừng phục vụ, ảnh hưởng tính sẵn sàng.', 'Trung bình'],
        ],
        col_widths=[3.2, 5.4, 5.2, 2.2]
    )

    add_sec_heading(doc, '1.4.', 'Mục tiêu bảo mật (CIA) và mục tiêu chức năng')
    add_body(
        doc,
        'Về mục tiêu bảo mật, hệ thống hướng tới bảo vệ toàn diện ba yếu tố cốt lõi của tam giác an toàn thông tin (CIA). Tính bí '
        'mật được đảm bảo thông qua giao thức HTTPS/TLS khi truyền tải, mã hóa AES-256-GCM khi lưu trữ và kiểm soát truy cập nghiêm '
        'ngặt bằng RBAC kết hợp ACL. Tính toàn vẹn được duy trì nhờ thẻ xác thực AuthTag 128-bit của chế độ GCM, kiểm tra chữ ký '
        'nhị phân Magic Bytes, làm sạch dữ liệu chống NoSQL Injection/XSS và ghi nhận nhật ký Audit Log. Tính sẵn sàng được củng cố '
        'bởi cơ chế Rate Limiting chống brute-force/DDoS, hạn mức dung lượng người dùng (Storage Quota) và đóng gói bằng Docker Compose.'
    )
    add_body(
        doc,
        'Về mục tiêu chức năng, sản phẩm demo hoàn thiện đầy đủ các nghiệp vụ thiết yếu: đăng ký, đăng nhập, đăng xuất và bật/tắt '
        '2FA TOTP; tải lên, tải xuống, tạo thư mục, đổi tên, xóa vào thùng rác, khôi phục và xem trước ảnh/PDF; chia sẻ nội bộ cho '
        'người dùng khác theo quyền Viewer hoặc Editor; tạo link chia sẻ công khai hỗ trợ thời hạn, mật khẩu và giới hạn lượt tải; '
        'phân quyền Admin và User kèm trang quản trị giám sát người dùng, dung lượng và Audit Log.'
    )

    add_sec_heading(doc, '1.5.', 'Phạm vi và giới hạn của đề tài')
    add_body(
        doc,
        'Trong khuôn khổ đồ án môn học Phát triển phần mềm Web an toàn, hệ thống SecureCloud Drive được triển khai trên mô hình '
        'Docker Compose đơn nút (single-node), lưu trữ bản mã tập tin trên Docker Volume cục bộ và sử dụng chứng chỉ SSL tự ký do '
        'Nginx quản lý nhằm thuận tiện cho việc trình diễn và kiểm thử tấn công mẫu. Các bài toán mở rộng quy mô doanh nghiệp như '
        'mã hóa đầu cuối phía trình duyệt (Client-side E2EE), tích hợp dịch vụ quét virus ClamAV thời gian thực, lưu trữ phân tán '
        'S3/MinIO và giám sát an ninh tập trung SIEM sẽ được đặt ra ở phần hướng phát triển.'
    )

    # ==================== CHƯƠNG 2 ====================
    add_chapter_heading(doc, 'CHƯƠNG 2: CƠ SỞ LÝ THUYẾT', page_break=True)

    add_sec_heading(doc, '2.1.', 'Ba yếu tố an toàn thông tin (CIA) và Security by Design')
    add_body(
        doc,
        'Mô hình CIA (Confidentiality – Integrity – Availability) là chuẩn mực nền tảng để đánh giá mức độ an toàn của mọi hệ thống '
        'thông tin. Đối với nền tảng lưu trữ tập tin đám mây, tính bí mật (Confidentiality) đòi hỏi dữ liệu không bị đọc trộm cả '
        'trên đường truyền mạng lẫn trên ổ đĩa lưu trữ vật lý. Tính toàn vẹn (Integrity) yêu cầu tập tin và siêu dữ liệu không bị '
        'chỉnh sửa trái phép, đồng thời mọi hành vi can thiệp vào bản mã phải được phát hiện tức thì. Tính sẵn sàng (Availability) '
        'bảo đảm người dùng hợp lệ luôn có thể truy cập và tải dữ liệu ổn định ngay cả khi hệ thống đối mặt với các hành vi lạm dụng '
        'tài nguyên.'
    )
    add_body(
        doc,
        'Để hiện thực hóa mô hình CIA một cách bền vững, đề tài áp dụng nguyên tắc Bảo mật ngay từ thiết kế (Security by Design). '
        'Thay vì xây dựng xong phần mềm rồi mới chắp vá lỗ hổng ở giai đoạn cuối, các nguyên tắc như đặc quyền tối thiểu (Least '
        'Privilege), mặc định từ chối (Secure by Default), không tin cậy bất kỳ dữ liệu đầu vào nào từ phía máy khách và phòng thủ '
        'theo chiều sâu (Defense in Depth) được đưa trực tiếp vào kiến trúc hệ thống ngay từ bước thiết kế cơ sở dữ liệu và API.'
    )

    add_sec_heading(doc, '2.2.', 'OWASP Top 10 và các lỗ hổng liên quan đến lưu trữ tập tin')
    add_body(
        doc,
        'OWASP Top 10 (2021) là tài liệu tham chiếu chuẩn quốc tế tổng hợp mười nhóm lỗ hổng bảo mật nghiêm trọng nhất trên ứng dụng '
        'web. Với hệ thống lưu trữ và chia sẻ tập tin, các lỗ hổng xuất hiện với tần suất và mức độ nguy hiểm cao nhất bao gồm: '
        'Broken Access Control (tiêu biểu là IDOR), Cryptographic Failures (lưu mật khẩu/tệp không mã hóa), Injection (NoSQL Injection '
        'và XSS), Security Misconfiguration, Identification and Authentication Failures và Software and Data Integrity Failures (tải '
        'lên tệp giả mạo). Bảng 2.1 trình bày ánh xạ giữa các hạng mục OWASP Top 10 và biện pháp phòng thủ tương ứng trong SecureCloud Drive.'
    )

    add_table_epu(
        doc, 'Bảng 2.1.', 'Ánh xạ OWASP Top 10 (2021) với biện pháp bảo mật áp dụng',
        ['Mã OWASP', 'Nhóm lỗ hổng', 'Nguy cơ với lưu trữ tập tin', 'Biện pháp áp dụng trong đề tài'],
        [
            ['A01:2021', 'Broken Access Control', 'User A đổi fileId để tải/xóa file User B (IDOR); truy cập trái phép trang Admin.', 'RBAC + ACL theo từng file; kiểm tra quyền sở hữu ở mọi API; trả 403 & ghi Audit Log.'],
            ['A02:2021', 'Cryptographic Failures', 'Lộ mật khẩu bản rõ; đọc trộm file trên đĩa; nghe lén kết nối HTTP.', 'Băm mật khẩu bcrypt (cost 12); mã hóa AES-256-GCM; bắt buộc HTTPS/TLS 1.2–1.3.'],
            ['A03:2021', 'Injection (NoSQLi, XSS)', 'Gửi {"$ne": null} vào form login; đặt tên file chứa <script> gây XSS.', 'Middleware chặn khóa "$" hoặc "." (trả 400); lọc thẻ HTML/script; bật header CSP.'],
            ['A04:2021', 'Insecure Design', 'Link chia sẻ tồn tại vô thời hạn; upload không kiểm soát làm đầy đĩa.', 'Phân tích STRIDE; áp dụng Storage Quota; link có mật khẩu, hạn dùng và số lượt tải.'],
            ['A05:2021', 'Security Misconfiguration', 'Lộ phiên bản máy chủ; CORS mở rộng (*); thiếu HTTP security headers.', 'Helmet (CSP, nosniff, HSTS), ẩn server_tokens Nginx, CORS whitelist, non-root Docker.'],
            ['A07:2021', 'Auth Failures', 'Brute-force mật khẩu; đánh cắp hoặc sửa đổi payload JWT.', 'Rate Limit login (5 lần/phút -> 429); JWT HS256; Refresh cookie httpOnly; 2FA TOTP.'],
            ['A08:2021', 'Data Integrity Failures', 'Đổi đuôi .exe thành .jpg để upload mã độc; Path Traversal ghi đè tệp.', 'Whitelist đuôi file, kiểm tra Magic Bytes, chặn "../", lưu UUID; xác thực GCM AuthTag.'],
            ['A09:2021', 'Logging Failures', 'Không phát hiện được hành vi dò quét IDOR, brute-force hay upload mã độc.', 'Ghi đầy đủ vào auditLogs kèm IP, User-Agent, trạng thái (success/failure/blocked).'],
        ],
        col_widths=[2.1, 3.2, 4.7, 6.0]
    )

    add_sec_heading(doc, '2.3.', 'Xác thực: mật khẩu băm (bcrypt), JWT, Refresh Token và 2FA TOTP')
    add_body(
        doc,
        'Để bảo vệ thông tin đăng nhập của người dùng, mật khẩu tuyệt đối không được lưu dưới dạng bản rõ hay băm bằng các thuật toán '
        'tốc độ cao như MD5, SHA-1. Hệ thống sử dụng thuật toán bcrypt với hệ số chi phí (cost factor) bằng 12. Cơ chế tự động sinh '
        'muối ngẫu nhiên (salt) cho từng mật khẩu kết hợp độ trễ tính toán có chủ đích giúp vô hiệu hóa các cuộc tấn công bằng bảng '
        'cầu vồng và giảm mạnh tốc độ dò mật khẩu ngoại tuyến.'
    )
    add_body(
        doc,
        'Sau khi xác thực mật khẩu thành công, hệ thống duy trì phiên làm việc bằng cặp mã thông báo theo chuẩn RFC 7519 (JSON Web '
        'Token). Access Token có thời hạn ngắn (15 phút), chứa định danh người dùng và vai trò, được ký số bằng thuật toán HMAC-SHA256 '
        'và gửi trong header Authorization: Bearer. Refresh Token có thời hạn dài hơn (7 ngày), được lưu trong cookie với ba cờ bảo '
        'vệ nghiêm ngặt là httpOnly (ngăn mã JavaScript/XSS đọc trộm), Secure (chỉ truyền trên HTTPS) và SameSite=Strict (ngăn chặn '
        'CSRF). Mỗi lần làm mới phiên, hệ thống xác minh mã băm SHA-256 của Refresh Token trong MongoDB và xoay vòng cấp cặp token '
        'mới (Refresh Token Rotation) như minh họa ở Hình 2.2.'
    )
    add_body(
        doc,
        'Nhằm tăng cường bảo vệ tài khoản ngay cả khi mật khẩu bị lộ, hệ thống tích hợp xác thực hai yếu tố 2FA TOTP theo tiêu chuẩn '
        'RFC 6238. Khi người dùng kích hoạt 2FA, máy chủ sinh khóa bí mật ngẫu nhiên và xuất mã QR để quét vào ứng dụng Google '
        'Authenticator hoặc Authy. Mã OTP 6 chữ số được sinh tự động theo chu kỳ 30 giây; ở các lần đăng nhập tiếp theo, người dùng '
        'phải vượt qua cả bước kiểm tra mật khẩu lẫn bước xác minh mã TOTP mới được cấp phiên làm việc chính thức.'
    )

    add_figure_epu(doc, 'hinh_2_2.png', 'Hình 2.2.', 'Luồng xác thực JWT Access Token và Refresh Token Rotation', width_in=6.0)

    add_sec_heading(doc, '2.4.', 'Kiểm soát truy cập: RBAC kết hợp ACL và nguy cơ IDOR')
    add_body(
        doc,
        'Mô hình Kiểm soát truy cập theo vai trò (RBAC – Role-Based Access Control) phân tách rõ hai vai trò ở cấp độ hệ thống là '
        'Người dùng thông thường (user) và Quản trị viên (admin). Các tuyến API quản trị như xem danh sách tài khoản, thay đổi hạn '
        'mức dung lượng hay tra cứu Audit Log đều được bảo vệ bởi middleware requireAdmin, từ chối mọi yêu cầu từ tài khoản thường '
        'với mã lỗi HTTP 403 Forbidden.'
    )
    add_body(
        doc,
        'Tuy nhiên, trong bài toán lưu trữ tập tin, mô hình RBAC đơn thuần không thể ngăn người dùng A truy cập vào tập tin của người '
        'dùng B nếu cả hai có cùng vai trò user. Lỗ hổng phổ biến phát sinh từ thiếu sót này là IDOR (Insecure Direct Object '
        'Reference), khi kẻ tấn công chỉ cần thay đổi mã định danh fileId trên đường dẫn API để tải trộm dữ liệu. Để khắc phục triệt '
        'để, SecureCloud Drive kết hợp RBAC với Danh sách kiểm soát truy cập (ACL) ở cấp từng tập tin thông qua collection shares. '
        'Mọi thao tác xem trước, tải xuống, đổi tên hay xóa đều bắt buộc kiểm tra đối chiếu định danh chủ sở hữu (owner) hoặc bản ghi '
        'chia sẻ hợp lệ (viewer/editor); mọi nỗ lực truy cập trái phép đều bị chặn (403) và ghi nhận vào Audit Log.'
    )

    add_sec_heading(doc, '2.5.', 'Mã hóa: TLS khi truyền, AES-256-GCM khi lưu và quản lý khóa')
    add_body(
        doc,
        'Trên đường truyền mạng, toàn bộ lưu lượng giữa trình duyệt người dùng và máy chủ được mã hóa bằng giao thức HTTPS/TLS 1.2–1.3 '
        'tại tầng Nginx Reverse Proxy, chống nghe lén và tấn công trung gian (Man-in-the-Middle). Đối với dữ liệu lưu trữ trên ổ '
        'đĩa, hệ thống áp dụng thuật toán mã hóa xác thực AES-256-GCM theo chuẩn NIST SP 800-38D kết hợp mô hình quản lý khóa Mã hóa '
        'phong bì (Envelope Encryption).'
    )
    add_body(
        doc,
        'Cụ thể, với mỗi tập tin tải lên, hệ thống sinh ngẫu nhiên một khóa mã hóa dữ liệu riêng (DEK – Data Encryption Key 256-bit) '
        'và một vector khởi tạo ngẫu nhiên (IV 96-bit) để mã hóa nội dung tệp, đồng thời thu về thẻ xác thực toàn vẹn AuthTag '
        '128-bit. Tiếp theo, khóa DEK được mã hóa (bọc) bằng khóa chính của hệ thống (Master KEK 256-bit) nạp từ biến môi trường '
        'trước khi lưu các tham số này vào MongoDB. Bản mã của tập tin được ghi ra Docker Volume dưới tên tệp UUID ngẫu nhiên (.enc). '
        'Bảng 2.2 so sánh lý do lựa chọn AES-256-GCM so với các thuật toán đối xứng phổ biến khác.'
    )

    add_table_epu(
        doc, 'Bảng 2.2.', 'So sánh các thuật toán mã hóa đối xứng phổ biến',
        ['Tiêu chí', 'AES-256-CBC', 'AES-256-GCM (Lựa chọn)', 'ChaCha20-Poly1305'],
        [
            ['Độ dài khóa', '256-bit', '256-bit', '256-bit'],
            ['Xác thực toàn vẹn (AEAD)', 'Không (cần ghép HMAC riêng, dễ lỗi padding)', 'Tích hợp sẵn AuthTag 128-bit', 'Tích hợp sẵn Poly1305 128-bit'],
            ['Khả năng xử lý song song', 'Mã hóa tuần tự', 'Hỗ trợ song song tốc độ cao', 'Hiệu năng cao trên CPU không có AES-NI'],
            ['Hỗ trợ phần cứng AES-NI', 'Có trên máy chủ x86_64', 'Có, tối ưu trực tiếp trong Node.js crypto', 'Chạy thuần phần mềm'],
            ['Mức độ phù hợp', 'Trung bình', 'Rất cao (chuẩn NIST, chống sửa đổi bản mã)', 'Cao (phù hợp thiết bị di động)'],
        ],
        col_widths=[3.2, 4.2, 4.4, 4.2]
    )

    add_sec_heading(doc, '2.6.', 'Bảo mật tải lên tập tin (Secure File Upload)')
    add_body(
        doc,
        'Tải lên tập tin là chức năng có nguy cơ bị khai thác cao nếu máy chủ chỉ tin tưởng phần mở rộng tên tệp hoặc header '
        'Content-Type do phía máy khách gửi lên. Để ngăn chặn kẻ tấn công đổi đuôi mã độc (ví dụ tệp thực thi .exe đổi thành .jpg) '
        'hoặc chèn ký tự điều hướng thư mục, hệ thống triển khai quy trình kiểm duyệt nhiều bước: đầu tiên là kiểm tra chống Path '
        'Traversal (từ chối mọi tên tệp chứa "..", "/", "\\" hoặc byte null); kế tiếp đối chiếu phần mở rộng với danh sách trắng '
        '(Whitelist gồm JPG, PNG, GIF, WEBP, PDF, DOCX, XLSX, PPTX, ZIP, TXT, CSV, JSON, MD); sau đó đọc trực tiếp các byte đầu tiên '
        'của luồng nhị phân (Magic Bytes) để vừa xác nhận khớp với định dạng khai báo (ví dụ JPEG bắt đầu bằng FF D8 FF, PDF bằng '
        '%PDF-), vừa chủ động chặn các chữ ký nhị phân nguy hiểm như Windows PE/EXE (4D 5A), Linux ELF (7F 45 4C 46) hay shell script.'
    )
    add_body(
        doc,
        'Bên cạnh đó, kích thước mỗi tệp bị giới hạn chặt chẽ tại cả tầng Nginx (30 MB) và Multer (25 MB), kết hợp kiểm tra hạn mức '
        'dung lượng của từng người dùng. Trên ổ đĩa lưu trữ, tập tin luôn được đổi sang tên ngẫu nhiên dạng UUID và khi phát lại cho '
        'trình duyệt luôn đính kèm header X-Content-Type-Options: nosniff nhằm vô hiệu hóa kỹ thuật MIME Sniffing.'
    )

    add_sec_heading(doc, '2.7.', 'Chống NoSQL Injection và Cross-Site Scripting (XSS)')
    add_body(
        doc,
        'Trong cơ sở dữ liệu hướng tài liệu MongoDB, các toán tử truy vấn đặc biệt được biểu diễn dưới dạng tên khóa bắt đầu bằng ký '
        'tự "$" (như $ne, $gt, $or, $regex) hoặc sử dụng dấu chấm "." để truy cập thuộc tính lồng nhau. Nếu ứng dụng truyền thẳng dữ '
        'liệu từ req.body vào truy vấn đăng nhập, kẻ tấn công có thể gửi payload {"email": {"$ne": null}, "password": {"$ne": null}} '
        'để vượt qua bước xác thực. Để phòng chống triệt để, hệ thống thiết lập middleware đệ quy noSqlInjectionGuard duyệt toàn bộ '
        'req.body, req.query và req.params; ngay khi phát hiện khóa chứa "$" hoặc ".", máy chủ lập tức ngắt yêu cầu, trả về mã lỗi '
        'HTTP 400 Bad Request và ghi cảnh báo vào Audit Log, đồng thời kết hợp kiểm tra kiểu chuỗi tường minh trong controller.'
    )
    add_body(
        doc,
        'Đối với lỗ hổng Cross-Site Scripting (XSS) — điển hình là việc kẻ tấn công đặt tên tập tin hoặc thư mục chứa mã kịch bản '
        'như <script>alert(1)</script> — hệ thống áp dụng phòng vệ hai tầng. Ở phía máy chủ, hàm làm sạch chuỗi loại bỏ toàn bộ khối '
        '<script>, thẻ HTML, thuộc tính sự kiện (onclick, onerror) và giao thức javascript: trước khi lưu vào MongoDB. Ở phía máy '
        'khách, thư viện React tự động thoát ký tự đặc biệt khi hiển thị ra DOM kết hợp chính sách Content Security Policy (CSP) nhằm '
        'ngăn trình duyệt thực thi mã kịch bản trái phép.'
    )

    add_sec_heading(doc, '2.8.', 'Chống CSRF, cấu hình CORS và Security Headers')
    add_body(
        doc,
        'Để ngăn chặn tấn công giả mạo yêu cầu liên trang (CSRF), SecureCloud Drive truyền Access Token thông qua header '
        'Authorization: Bearer vốn không bị trình duyệt tự động gửi kèm từ các trang web bên ngoài, còn Refresh Token trong cookie '
        'được gán thuộc tính SameSite=Strict và giới hạn đường dẫn tại /api/auth. Chính sách chia sẻ tài nguyên liên nguồn (CORS) '
        'được cấu hình theo danh sách trắng các nguồn gốc tin cậy thay vì cho phép mọi tên miền. Đồng thời, thư viện Helmet trên '
        'Express và cấu hình Nginx bổ sung đầy đủ các HTTP Security Headers như Content-Security-Policy, Strict-Transport-Security, '
        'X-Frame-Options: SAMEORIGIN và X-Content-Type-Options: nosniff nhằm giảm thiểu bề mặt tấn công phía trình duyệt.'
    )

    add_sec_heading(doc, '2.9.', 'Rate Limiting, chống Brute-force và DDoS')
    add_body(
        doc,
        'Nhằm phòng chống các cuộc tấn công dò mật khẩu tự động (Brute-force) và tấn công làm cạn kiệt tài nguyên ở lớp ứng dụng, hệ '
        'thống triển khai thư viện express-rate-limit theo hai mức ngưỡng. Mức toàn cục áp dụng trên toàn bộ nhóm đường dẫn /api với '
        'giới hạn 200 yêu cầu/phút cho mỗi địa chỉ IP. Mức nghiêm ngặt áp dụng riêng cho tuyến đăng nhập (/api/auth/login) và xác '
        'minh 2FA (/api/auth/verify-2fa) với ngưỡng tối đa 5 yêu cầu/phút/IP; khi vượt quá giới hạn, máy chủ tự động từ chối bằng mã '
        'HTTP 429 Too Many Requests và lưu sự kiện cảnh báo vào Audit Log.'
    )

    add_sec_heading(doc, '2.10.', 'Ghi nhật ký (Audit Log), giám sát và sao lưu, khôi phục')
    add_body(
        doc,
        'Ghi nhật ký hoạt động (Audit Log) là công cụ không thể thiếu giúp quản trị viên giám sát an ninh, phát hiện sớm các dấu '
        'hiệu xâm nhập và truy vết trách nhiệm sau sự cố. Mọi thao tác nghiệp vụ cũng như các nỗ lực tấn công bị ngăn chặn (NoSQL '
        'Injection, IDOR, sai Magic Bytes, Path Traversal, Brute-force 429, JWT giả mạo) đều được ghi vào collection auditLogs kèm '
        'dấu thời gian, địa chỉ IP nguồn, User-Agent và trạng thái phân loại (success, failure, blocked). Về sao lưu và khôi phục, '
        'việc tách biệt dữ liệu bền vững sang hai Docker Volume độc lập (mongo_data và encrypted_storage) cho phép thực hiện sao lưu '
        'định kỳ cơ sở dữ liệu bằng mongodump song song với đồng bộ kho tệp bản mã, trong khi khóa chính MASTER_ENCRYPTION_KEY được '
        'quản lý tách rời để bảo đảm an toàn dữ liệu.'
    )

    add_sec_heading(doc, '2.11.', 'Container hóa với Docker và nguyên tắc Defense in Depth')
    add_body(
        doc,
        'Container hóa bằng Docker và điều phối qua Docker Compose giúp chuẩn hóa môi trường vận hành, đồng thời tạo lớp cô lập an '
        'ninh hiệu quả giữa các dịch vụ. Trong kiến trúc đề tài, duy nhất container Nginx mở cổng 80/443 giao tiếp với bên ngoài; '
        'container API (chạy dưới tài khoản non-root appuser) và cơ sở dữ liệu MongoDB chỉ trao đổi trong mạng bridge nội bộ '
        'securecloud-net. Tổng hợp toàn bộ các cơ chế lý thuyết đã trình bày tạo thành mô hình Phòng thủ theo chiều sâu (Defense in '
        'Depth) gồm năm lớp bảo vệ liên hoàn như minh họa ở Hình 2.1.'
    )

    add_figure_epu(doc, 'hinh_2_1.png', 'Hình 2.1.', 'Sơ đồ mô hình Phòng thủ theo chiều sâu (Defense in Depth)', width_in=5.9)

    # ==================== CHƯƠNG 3 ====================
    add_chapter_heading(doc, 'CHƯƠNG 3: PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG', page_break=True)

    add_sec_heading(doc, '3.1.', 'Yêu cầu chức năng và phi chức năng')
    add_body(
        doc,
        'Dựa trên mục tiêu đã đặt ra ở Chương 1, hệ thống SecureCloud Drive được xác định gồm bảy nhóm yêu cầu chức năng trọng tâm '
        'như tổng hợp trong Bảng 3.1, đi kèm các yêu cầu phi chức năng khắt khe về bảo mật, hiệu năng và khả năng triển khai.'
    )

    add_table_epu(
        doc, 'Bảng 3.1.', 'Danh sách yêu cầu chức năng của hệ thống SecureCloud Drive',
        ['Mã YC', 'Nhóm chức năng', 'Mô tả chi tiết'],
        [
            ['FR-01', 'Xác thực & Phiên', 'Đăng ký, đăng nhập, đăng xuất, tự động làm mới Access Token qua Refresh Token cookie httpOnly.'],
            ['FR-02', 'Xác thực 2FA TOTP', 'Tạo mã QR, kích hoạt/tắt 2FA TOTP và yêu cầu mã OTP 6 số khi đăng nhập.'],
            ['FR-03', 'Quản lý tập tin', 'Upload, Download, tạo thư mục phân cấp (breadcrumb), đổi tên, tìm kiếm, xem trước ảnh/PDF/text.'],
            ['FR-04', 'Thùng rác & Quota', 'Xóa vào thùng rác, khôi phục, xóa vĩnh viễn, dọn sạch thùng rác và tự động cập nhật hạn mức bộ nhớ.'],
            ['FR-05', 'Chia sẻ nội bộ', 'Chia sẻ tập tin cho người dùng khác qua email theo quyền Viewer hoặc Editor và thu hồi quyền.'],
            ['FR-06', 'Link chia sẻ công khai', 'Tạo liên kết công khai có mật khẩu bảo vệ, thời hạn hết hạn và giới hạn số lượt tải tối đa.'],
            ['FR-07', 'Quản trị & Audit Log', 'Admin xem thống kê hệ thống, quản lý người dùng/dung lượng, khóa tài khoản và lọc xem Audit Log.'],
        ],
        col_widths=[1.8, 3.8, 10.4]
    )

    add_body(
        doc,
        'Về yêu cầu phi chức năng, hệ thống phải đảm bảo 100% tập tin lưu trữ được mã hóa AES-256-GCM; toàn bộ lưu lượng đi qua '
        'HTTPS/TLS; ngăn chặn thành công 8 kịch bản tấn công mẫu (NoSQL Injection, XSS, IDOR, Magic Bytes giả mạo, Path Traversal, '
        'Brute-force 429, Link quá hạn/quá lượt và JWT giả mạo); hỗ trợ kích thước tập tin tối đa 25 MB/tệp với hạn mức mặc định '
        '500 MB/người dùng; đóng gói đồng nhất qua Docker Compose và có giao diện trực quan tương tự Google Drive.'
    )

    add_sec_heading(doc, '3.2.', 'Mô hình đe dọa STRIDE theo từng luồng nghiệp vụ')
    add_body(
        doc,
        'Nhằm nhận diện sớm các lỗ hổng tiềm ẩn trước khi viết mã nguồn, nhóm áp dụng mô hình đe dọa STRIDE (Spoofing, Tampering, '
        'Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege) để phân tích bốn luồng nghiệp vụ trọng yếu '
        'gồm đăng nhập, tải lên, chia sẻ và tải xuống tập tin. Kết quả phân tích và biện pháp giảm thiểu tương ứng được trình bày '
        'trong Bảng 3.2.'
    )

    add_table_epu(
        doc, 'Bảng 3.2.', 'Phân tích mô hình đe dọa STRIDE theo từng luồng nghiệp vụ',
        ['Luồng nghiệp vụ', 'Nhóm STRIDE', 'Kịch bản đe dọa', 'Biện pháp giảm thiểu thiết kế'],
        [
            ['Đăng nhập (Login & 2FA)', 'Spoofing, DoS, Tampering', 'Brute-force mật khẩu; gửi NoSQLi {"$ne": null}; sửa payload JWT để leo thang quyền Admin.', 'Rate Limit 5 lần/phút (429); chặn NoSQLi (400); bcrypt cost 12; xác minh chữ ký JWT (401); 2FA TOTP.'],
            ['Tải lên tập tin (Upload)', 'Tampering, Elevation, DoS', 'Đổi đuôi .exe thành .jpg; tên file "../../etc/passwd"; tên file chứa <script>; upload làm đầy đĩa.', 'Whitelist + Magic Bytes; chặn Path Traversal; lưu UUID; lọc XSS; giới hạn 25 MB & Storage Quota.'],
            ['Chia sẻ tập tin (Share)', 'Info Disclosure, Repudiation', 'Lộ link công khai tồn tại vô thời hạn; chia sẻ nhầm quyền; không truy vết được người chia sẻ.', 'Token 24-byte ngẫu nhiên; mật khẩu bcrypt, hạn dùng, giới hạn lượt tải (410); ghi Audit Log.'],
            ['Tải xuống & Xem trước', 'Info Disclosure, Tampering', 'User A sửa ID tải file User B (IDOR); đọc trộm ổ đĩa; sửa bản mã trên đĩa; MIME sniffing XSS.', 'Kiểm tra Owner/ACL (403); giải mã AES-256-GCM kiểm chứng AuthTag; header nosniff.'],
        ],
        col_widths=[2.8, 2.5, 5.2, 5.5]
    )

    add_sec_heading(doc, '3.3.', 'Kiến trúc tổng thể hệ thống')
    add_body(
        doc,
        'Kiến trúc tổng thể của SecureCloud Drive được tổ chức gồm bốn thành phần chạy trong các container Docker độc lập và kết nối '
        'qua mạng nội bộ securecloud-net như minh họa ở Hình 3.1. Trình duyệt người dùng chỉ giao tiếp với hệ thống qua cổng 443 của '
        'Nginx Reverse Proxy; Nginx thực hiện kết thúc phiên TLS, chèn các Security Headers rồi chuyển tiếp yêu cầu giao diện tĩnh '
        'tới container Web (React Vite) và các yêu cầu nghiệp vụ /api/* tới container API (Node.js + Express). Container API tương '
        'tác với MongoDB để lưu siêu dữ liệu và đọc/ghi tệp bản mã AES-256-GCM vào Docker Volume encrypted_storage.'
    )

    add_figure_epu(doc, 'hinh_3_1.png', 'Hình 3.1.', 'Kiến trúc tổng thể hệ thống SecureCloud Drive', width_in=6.1)

    add_sec_heading(doc, '3.4.', 'Biểu đồ Use Case')
    add_body(
        doc,
        'Hệ thống phục vụ ba nhóm tác nhân chính là Khách chưa đăng nhập (Guest), Người dùng đã xác thực (User) và Quản trị viên '
        '(Admin). Khách có thể đăng ký, đăng nhập và tải tập tin qua liên kết công khai hợp lệ; Người dùng thực hiện toàn bộ nghiệp '
        'vụ lưu trữ, xem trước, chia sẻ và thiết lập 2FA; Quản trị viên quản lý danh sách người dùng, điều chỉnh hạn mức dung lượng '
        'và theo dõi nhật ký bảo mật Audit Log. Biểu đồ Use Case tổng quát được trình bày tại Hình 3.2.'
    )

    add_figure_epu(doc, 'hinh_3_2.png', 'Hình 3.2.', 'Biểu đồ Use Case tổng quát của hệ thống', width_in=5.9)

    add_sec_heading(doc, '3.5.', 'Thiết kế cơ sở dữ liệu (MongoDB)')
    add_body(
        doc,
        'Cơ sở dữ liệu MongoDB được thiết kế gồm năm collection chính là users, files, shares, shareLinks và auditLogs với các mối '
        'quan hệ tham chiếu chặt chẽ như thể hiện trên sơ đồ ERD ở Hình 3.3.'
    )

    add_figure_epu(doc, 'hinh_3_3.png', 'Hình 3.3.', 'Sơ đồ thực thể liên kết (ERD) của 5 collection MongoDB', width_in=6.1)

    add_numbered_item(doc, '1.', 'Collection users', 'Lưu thông tin tài khoản gồm họ tên (name), email duy nhất (email), mật khẩu băm (passwordHash), vai trò (role: user/admin), cấu hình bảo mật hai lớp (twoFactorEnabled, twoFactorSecret, twoFactorTempSecret), dung lượng sử dụng và hạn mức (storageUsed, storageQuota), trạng thái hoạt động (isActive) và mảng phiên đăng nhập refreshTokens lưu mã băm SHA-256.')
    add_numbered_item(doc, '2.', 'Collection files', 'Lưu siêu dữ liệu của tập tin và thư mục gồm tên đã lọc XSS (name), loại (file/folder), kiểu MIME, phần mở rộng, kích thước, tham chiếu chủ sở hữu (owner), thư mục cha (parentFolder), khóa lưu trữ ngẫu nhiên (storageKey), giá trị băm sha256, trạng thái thùng rác (isTrashed, trashedAt) và đối tượng encryption lưu tham số mã hóa AES-256-GCM (iv, authTag, encryptedDek, dekIv, dekAuthTag).')
    add_numbered_item(doc, '3.', 'Collection shares', 'Lưu danh sách kiểm soát truy cập (ACL) cho chia sẻ nội bộ gồm tham chiếu file, chủ sở hữu (owner), người nhận (sharedWith) và quyền hạn (permission: viewer/editor), có chỉ mục duy nhất trên cặp (file, sharedWith).')
    add_numbered_item(doc, '4.', 'Collection shareLinks', 'Lưu các liên kết chia sẻ công khai gồm tham chiếu file, người tạo (createdBy), mã token ngẫu nhiên 24-byte duy nhất, mật khẩu băm bcrypt (passwordHash), thời điểm hết hạn (expiresAt), giới hạn lượt tải (maxDownloads), bộ đếm lượt tải (downloadCount) và trạng thái hoạt động (isActive).')
    add_numbered_item(doc, '5.', 'Collection auditLogs', 'Lưu toàn bộ nhật ký hoạt động và cảnh báo an ninh gồm tham chiếu user, userEmail, mã hành động (action), loại tài nguyên (resourceType), trạng thái (success/failure/blocked), chi tiết sự kiện, địa chỉ IP và User-Agent.')

    add_sec_heading(doc, '3.6.', 'Biểu đồ tuần tự các luồng nghiệp vụ trọng tâm')
    add_body(
        doc,
        'Ba biểu đồ tuần tự dưới đây mô tả chi tiết trình tự tương tác giữa các thành phần đối với những luồng xử lý có yêu cầu bảo '
        'mật cao nhất trong hệ thống: đăng nhập có xác thực 2FA TOTP, tải lên tập tin kèm mã hóa AES-256-GCM và tạo – truy cập liên '
        'kết chia sẻ công khai.'
    )

    add_sub_heading(doc, '3.6.1.', 'Luồng đăng nhập có xác thực 2FA TOTP')
    add_body(
        doc,
        'Yêu cầu đăng nhập đi qua bộ giới hạn tần suất (Rate Limiting) và bộ lọc NoSQL Injection trước khi đối chiếu mật khẩu băm '
        'bcrypt. Khi tài khoản bật 2FA, máy chủ phát hành tempToken thời hạn 5 phút và chỉ cấp Access Token cùng Refresh Token cookie '
        'sau khi người dùng cung cấp đúng mã OTP 6 chữ số tại bước xác minh tiếp theo (Hình 3.4).'
    )
    add_figure_epu(doc, 'hinh_3_4.png', 'Hình 3.4.', 'Biểu đồ tuần tự luồng đăng nhập có xác thực 2FA TOTP', width_in=6.0)

    add_sub_heading(doc, '3.6.2.', 'Luồng tải lên tập tin và mã hóa AES-256-GCM')
    add_body(
        doc,
        'Tập tin sau khi được Multer tiếp nhận vào bộ nhớ sẽ lần lượt trải qua kiểm tra chống Path Traversal, đối chiếu phần mở rộng '
        'whitelist, kiểm tra Magic Bytes, kiểm tra hạn mức dung lượng và làm sạch tên tệp chống XSS. Sau đó, Crypto Engine sinh khóa '
        'DEK ngẫu nhiên để mã hóa nội dung bằng AES-256-GCM, bọc DEK bằng Master KEK, ghi bản mã ra tệp <uuid>.enc và lưu metadata '
        'vào MongoDB (Hình 3.5).'
    )
    add_figure_epu(doc, 'hinh_3_5.png', 'Hình 3.5.', 'Biểu đồ tuần tự luồng tải lên và mã hóa AES-256-GCM', width_in=6.0)

    add_sub_heading(doc, '3.6.3.', 'Luồng tạo và truy cập liên kết chia sẻ công khai')
    add_body(
        doc,
        'Chủ sở hữu khởi tạo liên kết kèm các ràng buộc mật khẩu, thời hạn và giới hạn lượt tải. Khi khách truy cập liên kết, máy chủ '
        'kiểm tra trạng thái còn hiệu lực, thời hạn và bộ đếm lượt tải (trả về mã 410 Gone nếu vi phạm), xác minh mật khẩu bcrypt nếu '
        'có, tăng bộ đếm lượt tải, giải mã tập tin và trả luồng dữ liệu kèm header nosniff (Hình 3.6).'
    )
    add_figure_epu(doc, 'hinh_3_6.png', 'Hình 3.6.', 'Biểu đồ tuần tự luồng tạo và truy cập link chia sẻ công khai', width_in=6.0)

    add_sec_heading(doc, '3.7.', 'Thiết kế API và ma trận phân quyền')
    add_body(
        doc,
        'Hệ thống cung cấp bộ RESTful API chia thành bốn nhóm tài nguyên rõ ràng. Bảng 3.3 liệt kê danh sách các endpoint trọng yếu '
        'và Bảng 3.4 thể hiện ma trận phân quyền chi tiết cho năm nhóm đối tượng sử dụng.'
    )

    add_table_epu(
        doc, 'Bảng 3.3.', 'Danh sách các API chính của hệ thống',
        ['Nhóm', 'Phương thức & Đường dẫn', 'Xác thực / Quyền', 'Chức năng chính'],
        [
            ['Auth', 'POST /api/auth/register', 'Công khai', 'Đăng ký tài khoản mới (bcrypt cost 12)'],
            ['Auth', 'POST /api/auth/login', 'Công khai + RateLimit', 'Đăng nhập, trả JWT hoặc yêu cầu mã 2FA'],
            ['Auth', 'POST /api/auth/verify-2fa', 'TempToken + RateLimit', 'Xác minh mã TOTP 6 chữ số hoàn tất đăng nhập'],
            ['Auth', 'POST /api/auth/refresh | logout', 'Cookie httpOnly', 'Xoay vòng Refresh Token hoặc thu hồi phiên'],
            ['Auth', 'POST /api/auth/2fa/setup | enable | disable', 'JWT (User/Admin)', 'Tạo QR Code, kích hoạt hoặc tắt 2FA TOTP'],
            ['Files', 'GET /api/files', 'JWT (Owner)', 'Liệt kê file/thư mục, tìm kiếm, xem thùng rác'],
            ['Files', 'POST /api/files/folders', 'JWT (Owner)', 'Tạo thư mục mới (lọc XSS & Path Traversal)'],
            ['Files', 'POST /api/files/upload', 'JWT (Owner)', 'Kiểm tra Magic Bytes & mã hóa AES-256-GCM'],
            ['Files', 'GET /api/files/:id/download | preview', 'JWT (Owner/ACL)', 'Giải mã và tải xuống hoặc xem trước ảnh/PDF'],
            ['Files', 'PATCH /api/files/:id/rename', 'JWT (Owner/Editor)', 'Đổi tên tập tin/thư mục kèm làm sạch XSS'],
            ['Files', 'POST /api/files/:id/trash | restore', 'JWT (Owner)', 'Chuyển vào thùng rác hoặc khôi phục'],
            ['Files', 'DELETE /api/files/:id | /trash/empty', 'JWT (Owner)', 'Xóa vĩnh viễn tệp bản mã & hoàn trả quota'],
            ['Shares', 'POST /api/shares/user | GET /shared-with-me', 'JWT (Owner/User)', 'Chia sẻ nội bộ (Viewer/Editor) & xem file được chia sẻ'],
            ['Shares', 'POST /api/shares/link', 'JWT (Owner)', 'Tạo link công khai (mật khẩu, hạn dùng, lượt tải)'],
            ['Shares', 'GET/POST /api/shares/public/:token(/download)', 'Công khai (+Pass)', 'Xem thông tin & tải tập tin qua link công khai'],
            ['Admin', 'GET /api/admin/stats | users | audit-logs', 'JWT (Admin)', 'Thống kê, quản lý người dùng và xem Audit Log'],
            ['Admin', 'PATCH /api/admin/users/:id', 'JWT (Admin)', 'Cập nhật vai trò, hạn mức dung lượng, khóa tài khoản'],
        ],
        col_widths=[1.7, 5.7, 3.2, 5.4]
    )

    add_table_epu(
        doc, 'Bảng 3.4.', 'Ma trận phân quyền truy cập (Admin, Owner, Editor, Viewer, Khách)',
        ['Chức năng / Tài nguyên', 'Admin', 'Owner', 'Editor', 'Viewer', 'Khách'],
        [
            ['Đăng ký / Đăng nhập / 2FA cá nhân', 'Có', 'Có', 'Có', 'Có', 'Đăng ký/Nhập'],
            ['Upload & Tạo thư mục cá nhân', 'Có', 'Có', 'Drive riêng', 'Drive riêng', 'Không'],
            ['Xem trước & Tải xuống tập tin', 'File riêng', 'Có', 'Có', 'Có', 'Qua Link'],
            ['Đổi tên tập tin được chia sẻ', 'File riêng', 'Có', 'Có', 'Không (403)', 'Không (401)'],
            ['Xóa vào thùng rác / Xóa vĩnh viễn', 'File riêng', 'Có', 'Không (403)', 'Không (403)', 'Không (401)'],
            ['Chia sẻ user khác & Tạo/Thu hồi Link', 'File riêng', 'Có', 'Không (403)', 'Không (403)', 'Không (401)'],
            ['Truy cập file người khác qua ID (IDOR)', 'Không (403)', 'Không (403)', 'Không (403)', 'Không (403)', 'Không (401)'],
            ['Quản lý người dùng, Quota & Audit Log', 'Có', 'Không (403)', 'Không (403)', 'Không (403)', 'Không (401)'],
        ],
        col_widths=[5.5, 2.1, 2.0, 2.1, 2.1, 2.2]
    )

    # ==================== CHƯƠNG 4 ====================
    add_chapter_heading(doc, 'CHƯƠNG 4: TRIỂN KHAI VÀ KẾT QUẢ', page_break=True)

    add_sec_heading(doc, '4.1.', 'Môi trường và công nghệ sử dụng')
    add_body(
        doc,
        'Hệ thống được phát triển trên môi trường Node.js 20 và triển khai đóng gói hoàn chỉnh trên Docker Desktop. Bảng 4.1 tổng '
        'hợp các thành phần công nghệ, thư viện bảo mật và công cụ kiểm thử đã được áp dụng trong quá trình xây dựng sản phẩm.'
    )

    add_table_epu(
        doc, 'Bảng 4.1.', 'Môi trường và công nghệ triển khai hệ thống',
        ['Thành phần', 'Công nghệ / Thư viện', 'Vai trò trong hệ thống'],
        [
            ['Backend API', 'Node.js 20, Express 4.21', 'Xử lý RESTful API và chuỗi middleware bảo mật'],
            ['Cơ sở dữ liệu', 'MongoDB 7, Mongoose 8.9', 'Lưu trữ 5 collection (users, files, shares, shareLinks, auditLogs)'],
            ['Mã hóa lưu trữ', 'Node.js crypto (AES-256-GCM), Docker Volume', 'Mã hóa phong bì và lưu tệp bản mã <uuid>.enc'],
            ['Xác thực mạnh', 'bcryptjs, jsonwebtoken, otplib, qrcode, cookie-parser', 'Băm mật khẩu, JWT + Refresh cookie httpOnly, 2FA TOTP'],
            ['Bảo mật ứng dụng', 'helmet, cors, express-rate-limit, multer + Magic Bytes', 'Headers bảo mật, chống brute-force 429, NoSQLi/XSS/IDOR'],
            ['Frontend SPA', 'React 18, Vite 6, Axios, Lucide Icons', 'Giao diện kiểu Google Drive, tự động làm mới token'],
            ['Hạ tầng & Proxy', 'Docker Compose, Nginx 1.27 Alpine (OpenSSL)', 'Đóng gói 4 container, HTTPS TLS 1.2/1.3, cô lập mạng'],
            ['Kiểm thử bảo mật', 'Script tự động (security-test.js), npm audit, Postman', 'Thực thi 8 ca tấn công mẫu và kiểm tra lỗ hổng thư viện'],
        ],
        col_widths=[3.1, 5.3, 7.6]
    )

    add_sec_heading(doc, '4.2.', 'Cấu trúc dự án và triển khai bằng Docker Compose')
    add_body(
        doc,
        'Dự án được phân chia thành bốn thư mục chính gồm backend (mã nguồn API và các tầng bảo mật), frontend (giao diện React '
        'Vite), nginx (cấu hình reverse proxy và sinh chứng chỉ SSL tự ký) và scripts (kịch bản kiểm thử bảo mật tự động). Tệp '
        'docker-compose.yml điều phối đồng bộ bốn container trên mạng nội bộ securecloud-net như thể hiện ở Hình 4.1 và trạng thái '
        'vận hành thực tế trên Docker Desktop ở Hình 4.2.'
    )

    add_code_box_epu(
        doc, 'Hình 4.1.', 'Cấu hình 4 container trong tệp docker-compose.yml',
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

    add_screenshot_box_epu(doc, 'Hình 4.2.', 'Trạng thái 4 container hoạt động trong Docker Desktop')

    add_sec_heading(doc, '4.3.', 'Cấu hình hạ tầng: HTTPS, UFW, Nginx và Security Headers')
    add_body(
        doc,
        'Tại tầng biên mạng, Nginx lắng nghe trên cổng 80 để tự động chuyển hướng (HTTP 301) sang cổng 443 sử dụng chứng chỉ SSL '
        'RSA 2048-bit cùng giao thức TLSv1.2 và TLSv1.3. Cấu hình đồng thời ẩn thông tin phiên bản máy chủ (server_tokens off), giới '
        'hạn dung lượng tải lên 30 MB và bổ sung các tiêu đề bảo mật HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy '
        '(Hình 4.3). Khi triển khai trên máy chủ Linux thực tế, tường lửa UFW được thiết lập chặn mặc định mọi kết nối đến và chỉ '
        'cho phép hai cổng 80/tcp, 443/tcp phục vụ lưu lượng web.'
    )

    add_code_box_epu(
        doc, 'Hình 4.3.', 'Cấu hình HTTPS và Security Headers trong nginx.conf',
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

    add_screenshot_box_epu(doc, 'Hình 4.4.', 'Chứng chỉ SSL tự ký và Security Headers phản hồi')

    add_sec_heading(doc, '4.4.', 'Cài đặt các cơ chế bảo mật chính')
    add_body(
        doc,
        'Các cơ chế bảo mật lớp ứng dụng và dữ liệu được lập trình thành những mô-đun tách biệt nhằm dễ dàng kiểm tra và bảo trì. '
        'Dưới đây là các đoạn mã cài đặt tiêu biểu cho mã hóa phong bì AES-256-GCM, kiểm duyệt Magic Bytes chống tải lên mã độc, '
        'chặn NoSQL Injection/Brute-force và xác thực 2FA TOTP kết hợp kiểm tra ACL chống IDOR.'
    )

    add_code_box_epu(
        doc, 'Đoạn mã 4.1.', 'Mã hóa phong bì AES-256-GCM (backend/src/utils/crypto.js)',
        """async function encryptAndSaveFile(plainBuffer) {
  const dek = crypto.randomBytes(32); // DEK 256-bit riêng cho từng file
  const fileIv = crypto.randomBytes(12);
  const fileCipher = crypto.createCipheriv('aes-256-gcm', dek, fileIv);
  const encryptedContent = Buffer.concat([fileCipher.update(plainBuffer), fileCipher.final()]);
  const fileAuthTag = fileCipher.getAuthTag();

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

    add_code_box_epu(
        doc, 'Đoạn mã 4.2.', 'Kiểm tra Magic Bytes và chống Path Traversal (backend/src/utils/magicBytes.js)',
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

    add_code_box_epu(
        doc, 'Đoạn mã 4.3.', 'Chặn NoSQL Injection (400) và Brute-force (429) (backend/src/middleware/security.js)',
        """const loginLimiter = rateLimit({
  windowMs: env.loginRateLimitWindowMs, max: env.loginRateLimitMax,
  handler: async (req, res) => {
    await logAudit(req, { action: 'LOGIN_RATE_LIMITED', resourceType: 'security', status: 'blocked' });
    res.status(429).json({ error: 'Quá nhiều lần đăng nhập thất bại (429 Too Many Requests).' });
  },
});

async function noSqlInjectionGuard(req, res, next) {
  for (const src of [req.body, req.query, req.params]) {
    const offendingKey = findNoSqlInjection(src); // Chặn mọi khóa bắt đầu bằng "$" hoặc chứa "."
    if (offendingKey) {
      await logAudit(req, { action: 'NOSQL_INJECTION_BLOCKED', resourceType: 'security', status: 'blocked' });
      return res.status(400).json({ error: 'NoSQL Injection đã bị chặn.' });
    }
  }
  next();
}"""
    )

    add_code_box_epu(
        doc, 'Đoạn mã 4.4.', 'Xác minh 2FA TOTP và kiểm tra ACL chống IDOR (authController.js & fileController.js)',
        """// Xác minh mã TOTP 6 chữ số khi đăng nhập 2FA
const isValid = authenticator.check(code.trim(), user.twoFactorSecret);
if (!isValid) {
  await logAudit(req, { user, action: 'TWO_FACTOR_FAILED', resourceType: 'auth', status: 'failure' });
  return res.status(401).json({ error: 'Mã xác thực 2FA không chính xác.' });
}

// Kiểm tra quyền sở hữu / ACL chống IDOR trước khi giải mã tệp
const access = await resolveAccess(file, req.user._id);
if (!access) {
  await logAudit(req, { action: 'IDOR_ACCESS_BLOCKED', resourceType: 'security', status: 'blocked' });
  return res.status(403).json({ error: 'Bạn không có quyền truy cập tập tin này (403 Forbidden).' });
}"""
    )

    add_sec_heading(doc, '4.5.', 'Giao diện sản phẩm demo')
    add_body(
        doc,
        'Giao diện ứng dụng được xây dựng trên nền React (Vite) theo phong cách trực quan tương tự Google Drive, giúp người dùng '
        'dễ dàng thao tác quản lý tập tin, theo dõi hạn mức bộ nhớ, bật/tắt 2FA TOTP, chia sẻ nội bộ hoặc tạo liên kết công khai '
        'và giám sát nhật ký bảo mật trên trang Admin. Các màn hình tiêu biểu của sản phẩm được minh họa từ Hình 4.5 đến Hình 4.8.'
    )

    add_screenshot_box_epu(doc, 'Hình 4.5.', 'Giao diện đăng nhập và thiết lập bảo mật 2FA TOTP')
    add_screenshot_box_epu(doc, 'Hình 4.6.', 'Giao diện Drive của tôi hiển thị tập tin mã hóa AES-256-GCM')
    add_screenshot_box_epu(doc, 'Hình 4.7.', 'Giao diện chia sẻ nội bộ và tạo link chia sẻ công khai')
    add_screenshot_box_epu(doc, 'Hình 4.8.', 'Giao diện trang Quản trị (Admin) và Nhật ký Audit Log')

    add_sec_heading(doc, '4.6.', 'Kiểm thử bảo mật: các ca thử tấn công và kết quả')
    add_body(
        doc,
        'Nhằm đánh giá khách quan hiệu quả của các lớp phòng vệ, nhóm xây dựng kịch bản kiểm thử tự động scripts/security-test.js '
        'thực thi tám ca tấn công trực tiếp vào API thông qua kênh HTTPS (https://localhost/api), đồng thời kiểm tra lỗ hổng thư '
        'viện phụ thuộc bằng lệnh npm audit (phần backend đạt 0 lỗ hổng đã biết). Toàn bộ tám kịch bản tấn công đều bị hệ thống '
        'phát hiện, ngăn chặn chính xác mã trạng thái mong đợi và ghi nhận đầy đủ vào Audit Log như tổng hợp tại Bảng 4.2 và Hình 4.9.'
    )

    add_table_epu(
        doc, 'Bảng 4.2.', 'Kịch bản và kết quả kiểm thử bảo mật (8 ca tấn công)',
        ['STT', 'Ca kiểm thử', 'Thao tác thực hiện', 'Mong đợi', 'Kết quả thực tế', 'Đánh giá'],
        [
            ['1', 'NoSQL Injection', 'Gửi {"$ne": null} ở form login', '400, bị chặn', 'HTTP 400 + AuditLog BLOCKED', 'Đạt'],
            ['2', 'XSS tên file', 'Đổi tên file thành <script>alert("xss")</script>report.txt', 'Được làm sạch', 'Lưu DB chỉ còn "report.txt"', 'Đạt'],
            ['3', 'IDOR', 'User A truy cập file của User B qua ID', '403 Forbidden', 'HTTP 403 + AuditLog BLOCKED', 'Đạt'],
            ['4', 'Upload mã độc', 'Đổi đuôi tệp .exe (header MZ) thành .jpg', 'Từ chối (Magic Bytes)', 'HTTP 400 (MALICIOUS_MAGIC_BYTES)', 'Đạt'],
            ['5', 'Path Traversal', 'Gửi tên file upload "../../etc/passwd"', 'Bị từ chối', 'HTTP 400 (PATH_TRAVERSAL)', 'Đạt'],
            ['6', 'Brute-force', 'Đăng nhập sai liên tục 8 lần trong 1 phút', '429 Too Many Requests', 'Chặn từ lần 6 với HTTP 429', 'Đạt'],
            ['7', 'Link quá lượt', 'Mở link giới hạn 1 lượt tải ở lần tải thứ 2', 'Từ chối tải', 'Lần 1: 200; Lần 2: HTTP 410', 'Đạt'],
            ['8', 'Token JWT giả', 'Sửa payload JWT (role:"admin") rồi gọi API', '401 Unauthorized', 'HTTP 401 + AuditLog BLOCKED', 'Đạt'],
        ],
        col_widths=[1.0, 2.7, 4.3, 2.8, 3.7, 1.5]
    )

    add_screenshot_box_epu(doc, 'Hình 4.9.', 'Kết quả chạy script kiểm thử bảo mật tự động (8/8 PASS)')

    add_sec_heading(doc, '4.7.', 'Đánh giá kết quả và hạn chế')
    add_body(
        doc,
        'Qua quá trình triển khai và thực nghiệm, SecureCloud Drive đã đáp ứng trọn vẹn các yêu cầu chức năng và bảo mật đề ra: toàn '
        'bộ tập tin lưu trữ được mã hóa AES-256-GCM dưới tên tệp UUID, xác thực 2FA TOTP vận hành chính xác, phân quyền RBAC+ACL chặt '
        'chẽ và 8/8 ca kiểm thử tấn công đều đạt yêu cầu kèm nhật ký truy vết trực quan trên trang quản trị.'
    )
    add_body(
        doc,
        'Bên cạnh kết quả đạt được, sản phẩm vẫn còn một số hạn chế nhất định trong phạm vi đồ án môn học: chưa tích hợp công cụ quét '
        'virus chuyên sâu (ClamAV) đối với mã độc nhúng trong tệp văn phòng hợp lệ; quá trình mã hóa vẫn thực hiện ở phía máy chủ nên '
        'chưa đạt chuẩn Zero-Knowledge đầu cuối; và chưa có cơ chế đẩy cảnh báo thời gian thực tới hệ thống giám sát tập trung SIEM.'
    )

    # ==================== KẾT LUẬN ====================
    add_chapter_heading(doc, 'KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN', page_break=True)

    add_body(
        doc,
        'Đề tài đã hoàn thành mục tiêu nghiên cứu và xây dựng thành công nền tảng lưu trữ, chia sẻ tập tin đám mây an toàn '
        'SecureCloud Drive trên nền Node.js, Express, MongoDB, React và Docker Compose. Quá trình thực hiện từ khâu khảo sát, mô hình '
        'hóa đe dọa STRIDE, thiết kế kiến trúc cho đến lập trình và kiểm thử tấn công đã khẳng định vai trò sống còn của tư duy "Bảo '
        'mật ngay từ thiết kế" (Security by Design) và nguyên tắc "Phòng thủ theo chiều sâu" (Defense in Depth) trong phát triển phần '
        'mềm web hiện đại.'
    )
    add_body(
        doc,
        'Về mặt hạn chế, sản phẩm demo hiện mới dừng ở quy mô triển khai đơn nút với kho lưu trữ Docker Volume, chưa có lớp quét '
        'virus chuyên sâu cho tập tin tài liệu, chưa thực hiện mã hóa đầu cuối phía trình duyệt và chưa tích hợp giám sát cảnh báo '
        'thời gian thực.'
    )
    add_body(
        doc,
        'Trong giai đoạn phát triển tiếp theo, hệ thống có thể được mở rộng theo bốn hướng chính: thứ nhất, tích hợp kho lưu trữ đối '
        'tượng tương thích S3 hoặc MinIO để mở rộng dung lượng linh hoạt và sao lưu đa vùng; thứ hai, ứng dụng Web Crypto API để nâng '
        'cấp sang mô hình mã hóa phía client (End-to-End Encryption); thứ ba, bổ sung container ClamAV quét mã độc tự động trước khi '
        'lưu trữ và kết nối Audit Log với hệ thống SIEM (như ELK Stack hoặc Wazuh); thứ tư, xây dựng tính năng quản lý phiên bản tập '
        'tin và đồng bộ đa thiết bị.'
    )

    # ==================== TÀI LIỆU THAM KHẢO ====================
    add_chapter_heading(doc, 'TÀI LIỆU THAM KHẢO', page_break=True)

    refs = [
        ('[1]', 'OWASP Foundation (2021), ', 'OWASP Top 10:2021 – The Ten Most Critical Web Application Security Risks', ', https://owasp.org/Top10/'),
        ('[2]', 'OWASP Foundation (2024), ', 'File Upload Cheat Sheet & REST Security Cheat Sheet', ', https://cheatsheetseries.owasp.org/'),
        ('[3]', 'Grassi, P. A., Fenton, J. L., Newton, E. M. et al. (2020), ', 'NIST Special Publication 800-63B: Digital Identity Guidelines', ', National Institute of Standards and Technology, https://pages.nist.gov/800-63-3/sp800-63b.html'),
        ('[4]', 'Dworkin, M. (2007), ', 'NIST Special Publication 800-38D: Recommendation for Block Cipher Modes of Operation: Galois/Counter Mode (GCM)', ', NIST, https://csrc.nist.gov/publications/detail/sp/800-38d/final'),
        ('[5]', 'M\'Raihi, D., Machani, S., Pei, M., & Rydell, J. (2011), ', 'RFC 6238: TOTP: Time-Based One-Time Password Algorithm', ', IETF, https://datatracker.ietf.org/doc/html/rfc6238'),
        ('[6]', 'Jones, M., Bradley, J., & Sakimura, N. (2015), ', 'RFC 7519: JSON Web Token (JWT)', ', IETF, https://datatracker.ietf.org/doc/html/rfc7519'),
        ('[7]', 'Rescorla, E. (2018), ', 'RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3', ', IETF, https://datatracker.ietf.org/doc/html/rfc8446'),
        ('[8]', 'Express.js Documentation (2025), ', 'Security Best Practices for Express in Production', ', OpenJS Foundation, https://expressjs.com/en/advanced/best-practice-security.html'),
        ('[9]', 'Mongoose Documentation (2025), ', 'Mongoose ODM v8.x Guide & Schema Validation', ', https://mongoosejs.com/docs/guide.html'),
        ('[10]', 'MongoDB Inc. (2025), ', 'MongoDB Security Checklist & Access Control Documentation', ', https://www.mongodb.com/docs/manual/administration/security-checklist/'),
        ('[11]', 'Docker Inc. (2025), ', 'Docker Compose & Container Security Best Practices', ', https://docs.docker.com/engine/security/'),
        ('[12]', 'NGINX & Cloudflare (2025), ', 'Configuring HTTPS Servers & Cloudflare Tunnel Documentation', ', https://nginx.org/en/docs/http/configuring_https_servers.html'),
    ]
    for idx, author, title, tail in refs:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.left_indent = Cm(1.1)
        p.paragraph_format.first_line_indent = Cm(-1.1)
        p.paragraph_format.line_spacing = 1.4
        p.paragraph_format.space_after = Pt(6)
        style_run(p.add_run(f'{idx}\t{author}'), size=13)
        style_run(p.add_run(title), size=13, italic=True)
        style_run(p.add_run(tail), size=13)


def main():
    doc = Document()

    normal = doc.styles['Normal']
    normal.font.name = FONT_NAME
    normal.font.size = Pt(13)
    normal.font.color.rgb = BLACK
    normal.paragraph_format.line_spacing = 1.5
    normal.paragraph_format.space_after = Pt(6)

    # Section 1: Cover Page ONLY (has solid black page border, no page number)
    sec1 = doc.sections[0]
    configure_margins(sec1)
    add_cover_page_border(sec1)
    build_cover_page(doc)

    # Section 2: Front matter pages 2-4 (no page border, no page number)
    sec2 = doc.add_section(WD_SECTION.NEW_PAGE)
    configure_margins(sec2)
    remove_page_border(sec2)
    sec2.header.is_linked_to_previous = False
    sec2.footer.is_linked_to_previous = False
    build_front_pages_2_to_4(doc)

    # Section 3: Main Body starting from Page 1 (no page border, centered black 13pt page number in HEADER!)
    sec3 = doc.add_section(WD_SECTION.NEW_PAGE)
    configure_margins(sec3)
    remove_page_border(sec3)
    set_top_center_page_number(sec3, start_at=1)
    build_main_content(doc)

    out_final = os.path.join(BASE_DIR, 'BaoCao_SecureCloudDrive_Final.docx')
    doc.save(out_final)
    print(f'Successfully generated EPU-formatted report: {out_final}')


if __name__ == '__main__':
    main()
