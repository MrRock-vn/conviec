import os
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Circle, FancyArrowPatch

OUT_DIR = os.path.join(os.path.dirname(__file__), 'diagrams')
os.makedirs(OUT_DIR, exist_ok=True)

plt.rcParams['font.sans-serif'] = ['DejaVu Sans', 'Arial']
plt.rcParams['axes.unicode_minus'] = False


def draw_box(ax, x, y, w, h, text, fc='#e8f0fe', ec='#1a73e8', tc='#0f172a', fs=9.5, fw='bold', radius=0.02):
    box = FancyBboxPatch(
        (x, y), w, h,
        boxstyle=f"round,pad=0.01,rounding_size={radius}",
        facecolor=fc, edgecolor=ec, linewidth=1.6
    )
    ax.add_patch(box)
    ax.text(x + w / 2, y + h / 2, text, ha='center', va='center', fontsize=fs, fontweight=fw, color=tc)


def draw_arrow(ax, x1, y1, x2, y2, text='', color='#334155', fs=8.2, ls='-', y_off=0.018):
    arr = FancyArrowPatch(
        (x1, y1), (x2, y2),
        arrowstyle='-|>', mutation_scale=13,
        color=color, linewidth=1.4, linestyle=ls
    )
    ax.add_patch(arr)
    if text:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2 + y_off
        ax.text(
            mx, my, text, ha='center', va='center', fontsize=fs, color='#1e293b',
            bbox=dict(boxstyle='round,pad=0.18', facecolor='white', edgecolor='none', alpha=0.88)
        )


def gen_hinh_2_1():
    """Hinh 2.1: So do Defense in Depth (cac lop phong thu)."""
    fig, ax = plt.subplots(figsize=(9.5, 5.8), dpi=220)
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 6.2)
    ax.axis('off')

    ax.text(5, 5.9, 'MÔ HÌNH PHÒNG THỦ THEO CHIỀU SÂU (DEFENSE IN DEPTH)', ha='center', va='center',
            fontsize=12.5, fontweight='bold', color='#0f172a')

    layers = [
        (0.4, 0.2, 9.2, 5.3, '#eff6ff', '#1d4ed8', 'Lớp 1: Mạng & Biên (Nginx HTTPS/TLS 1.3, HSTS, UFW, Docker Network)'),
        (0.9, 0.45, 8.2, 4.35, '#ecfeff', '#0e7490', 'Lớp 2: Ứng dụng & Giao tiếp (Helmet CSP, CORS, Rate Limit 429, NoSQL/XSS Guard)'),
        (1.4, 0.7, 7.2, 3.4, '#f0fdf4', '#15803d', 'Lớp 3: Xác thực & Phân quyền (bcrypt, JWT + Refresh httpOnly, 2FA TOTP, RBAC + ACL)'),
        (1.9, 0.95, 6.2, 2.45, '#fffbeb', '#b45309', 'Lớp 4: Kiểm soát Upload (Whitelist, Magic Bytes, Chống Traversal, UUID)'),
        (2.4, 1.2, 5.2, 1.5, '#fef2f2', '#b91c1c', 'Lớp 5: Dữ liệu & Giám sát\nAES-256-GCM Envelope Encryption (DEK/KEK)\nAudit Log tập trung & Sao lưu định kỳ'),
    ]

    for idx, (x, y, w, h, fc, ec, label) in enumerate(layers):
        box = FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.05,rounding_size=0.18",
                             facecolor=fc, edgecolor=ec, linewidth=1.8)
        ax.add_patch(box)
        if idx < 4:
            ax.text(5, y + h - 0.34, label, ha='center', va='center', fontsize=8.5, fontweight='bold', color=ec)
        else:
            ax.text(5, y + h / 2, label, ha='center', va='center', fontsize=9.5, fontweight='bold', color=ec)

    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, 'hinh_2_1.png'), dpi=220, bbox_inches='tight', facecolor='white')
    plt.close()


def gen_hinh_2_2():
    """Hinh 2.2: Luong JWT va Refresh Token Rotation."""
    fig, ax = plt.subplots(figsize=(9.5, 5.4), dpi=220)
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 6.0)
    ax.axis('off')

    ax.text(5, 5.75, 'LUỒNG XÁC THỰC JWT ACCESS TOKEN & REFRESH TOKEN ROTATION', ha='center', va='center',
            fontsize=11.5, fontweight='bold', color='#0f172a')

    actors = [(1.3, 'Client\n(React SPA)'), (5.0, 'API Server\n(Express + JWT)'), (8.7, 'MongoDB\n(users collection)')]
    for x, label in actors:
        draw_box(ax, x - 0.95, 4.9, 1.9, 0.55, label, fc='#1e3a8a', ec='#1e3a8a', tc='white', fs=9.2)
        ax.plot([x, x], [0.35, 4.9], color='#94a3b8', linestyle='--', linewidth=1.3)

    steps = [
        (1.3, 5.0, 4.45, '1. POST /api/auth/login (email, password)', '#1d4ed8', '-'),
        (5.0, 8.7, 4.0, '2. Truy vấn user & kiểm tra bcrypt.compare()', '#0f766e', '-'),
        (8.7, 5.0, 3.55, '3. Xác thực hợp lệ + Lưu SHA-256(refreshToken)', '#0f766e', '--'),
        (5.0, 1.3, 3.1, '4. Trả accessToken (15m) + Cookie httpOnly refreshToken (7d)', '#15803d', '--'),
        (1.3, 5.0, 2.55, '5. Gọi API kèm Header: Authorization: Bearer <accessToken>', '#1d4ed8', '-'),
        (5.0, 1.3, 2.1, '6. Khi accessToken hết hạn -> Trả về 401 Unauthorized', '#b91c1c', '--'),
        (1.3, 5.0, 1.55, '7. Tự động POST /api/auth/refresh (kèm Cookie httpOnly)', '#7c3aed', '-'),
        (5.0, 8.7, 1.1, '8. Xác minh hash token cũ & xoay vòng (Rotation) token mới', '#0f766e', '-'),
        (5.0, 1.3, 0.65, '9. Cấp cặp accessToken mới + refreshToken cookie mới', '#15803d', '--'),
    ]
    for x1, x2, y, label, col, ls in steps:
        draw_arrow(ax, x1, y, x2, y, label, color=col, ls=ls, fs=8.0, y_off=0.14)

    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, 'hinh_2_2.png'), dpi=220, bbox_inches='tight', facecolor='white')
    plt.close()


def gen_hinh_3_1():
    """Hinh 3.1: Kien truc tong the he thong SecureCloud Drive."""
    fig, ax = plt.subplots(figsize=(10, 5.4), dpi=220)
    ax.set_xlim(0, 10.5)
    ax.set_ylim(0, 5.8)
    ax.axis('off')

    ax.text(5.25, 5.5, 'KIẾN TRÚC TỔNG THỂ HỆ THỐNG SECURECLOUD DRIVE (DOCKER COMPOSE)', ha='center', va='center',
            fontsize=11.5, fontweight='bold', color='#0f172a')

    # Docker host boundary
    docker_box = FancyBboxPatch((2.6, 0.35), 7.65, 4.75, boxstyle="round,pad=0.06,rounding_size=0.15",
                                facecolor='#f8fafc', edgecolor='#475569', linewidth=1.6, linestyle='--')
    ax.add_patch(docker_box)
    ax.text(6.4, 4.9, 'Docker Compose Host — Mạng nội bộ cô lập (securecloud-net)', ha='center', va='center',
            fontsize=9.2, fontweight='bold', color='#334155')

    # Client
    draw_box(ax, 0.25, 2.2, 1.75, 1.2, 'Client\n(Trình duyệt)\nReact SPA', fc='#dbeafe', ec='#1d4ed8', fs=9.2)

    # Nginx
    draw_box(ax, 2.95, 2.05, 1.85, 1.5, 'Nginx Proxy\nPort 80 -> 443\nTLS 1.2/1.3\nSecurity Headers', fc='#dcfce7', ec='#15803d', fs=8.8)

    # Web container
    draw_box(ax, 5.45, 3.45, 1.9, 1.0, 'Web Container\nReact (Vite) Build\nStatic SPA', fc='#e0f2fe', ec='#0284c7', fs=8.8)

    # API container
    draw_box(ax, 5.45, 1.15, 1.95, 1.75, 'API Container\nNode.js + Express\nJWT/2FA, RBAC/ACL\nMagic Bytes, Helmet\nAES-256-GCM', fc='#fef3c7', ec='#d97706', fs=8.3)

    # MongoDB
    draw_box(ax, 8.1, 2.95, 1.85, 1.35, 'MongoDB 7\nusers, files,\nshares, shareLinks,\nauditLogs\n(mongo_data)', fc='#ede9fe', ec='#6d28d9', fs=8.2)

    # Encrypted Volume
    draw_box(ax, 8.1, 0.85, 1.85, 1.35, 'Kho Tập tin Mã hóa\nDocker Volume\n(encrypted_storage)\n<uuid>.enc\n(AES-256-GCM)', fc='#fee2e2', ec='#dc2626', fs=8.2)

    draw_arrow(ax, 2.0, 2.8, 2.95, 2.8, 'HTTPS\n(443)', color='#15803d', fs=8.0, y_off=0.35)
    draw_arrow(ax, 4.8, 3.15, 5.45, 3.85, '/', color='#0284c7', fs=8.2, y_off=0.18)
    draw_arrow(ax, 4.8, 2.45, 5.45, 2.05, '/api/*', color='#d97706', fs=8.2, y_off=-0.2)
    draw_arrow(ax, 7.4, 2.4, 8.1, 3.45, 'Mongoose', color='#6d28d9', fs=8.0, y_off=0.22)
    draw_arrow(ax, 7.4, 1.65, 8.1, 1.5, 'Đọc/Ghi\nCiphertext', color='#dc2626', fs=7.8, y_off=-0.28)

    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, 'hinh_3_1.png'), dpi=220, bbox_inches='tight', facecolor='white')
    plt.close()


def gen_hinh_3_2():
    """Hinh 3.2: Bieu do Use Case."""
    fig, ax = plt.subplots(figsize=(9.8, 6.2), dpi=220)
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 6.5)
    ax.axis('off')

    ax.text(5, 6.25, 'BIỂU ĐỒ USE CASE TỔNG QUÁT — SECURECLOUD DRIVE', ha='center', va='center',
            fontsize=11.5, fontweight='bold', color='#0f172a')

    # System boundary
    sys_box = FancyBboxPatch((2.35, 0.3), 5.3, 5.6, boxstyle="round,pad=0.05,rounding_size=0.12",
                             facecolor='#f8fafc', edgecolor='#334155', linewidth=1.6)
    ax.add_patch(sys_box)
    ax.text(5.0, 5.7, 'Hệ thống SecureCloud Drive', ha='center', va='center', fontsize=9.8, fontweight='bold', color='#1e293b')

    def draw_actor(x, y, label, col='#1d4ed8'):
        ax.add_patch(Circle((x, y + 0.38), 0.16, facecolor='#eff6ff', edgecolor=col, linewidth=1.6))
        ax.plot([x, x], [y + 0.22, y - 0.12], color=col, linewidth=1.6)
        ax.plot([x - 0.2, x + 0.2], [y + 0.1, y + 0.1], color=col, linewidth=1.6)
        ax.plot([x, x - 0.16], [y - 0.12, y - 0.36], color=col, linewidth=1.6)
        ax.plot([x, x + 0.16], [y - 0.12, y - 0.36], color=col, linewidth=1.6)
        ax.text(x, y - 0.55, label, ha='center', va='center', fontsize=9.0, fontweight='bold', color=col)

    draw_actor(1.0, 4.9, 'Khách\n(Guest)', '#64748b')
    draw_actor(1.0, 2.5, 'Người dùng\n(User)', '#1d4ed8')
    draw_actor(9.0, 2.5, 'Quản trị viên\n(Admin)', '#b91c1c')

    use_cases = [
        (5.0, 5.15, 'Đăng ký / Đăng nhập (JWT + 2FA)', '#e0f2fe', '#0284c7'),
        (5.0, 4.45, 'Truy cập & Tải file qua Link công khai', '#f1f5f9', '#475569'),
        (5.0, 3.7, 'Upload / Download (Mã hóa AES-256-GCM)', '#dcfce7', '#15803d'),
        (5.0, 3.0, 'Quản lý Thư mục, Đổi tên, Xem trước, Thùng rác', '#dcfce7', '#15803d'),
        (5.0, 2.3, 'Chia sẻ nội bộ (Viewer / Editor) & Tạo Link công khai', '#fef3c7', '#b45309'),
        (5.0, 1.6, 'Bật / Tắt xác thực 2FA TOTP (QR Code)', '#e0f2fe', '#0284c7'),
        (5.0, 0.85, 'Quản lý User, Hạn mức Quota & Xem Audit Log', '#fee2e2', '#b91c1c'),
    ]

    for cx, cy, label, fc, ec in use_cases:
        draw_box(ax, cx - 2.35, cy - 0.25, 4.7, 0.5, label, fc=fc, ec=ec, fs=8.5, radius=0.22)

    # Lines Guest
    for ty in [5.15, 4.45]:
        ax.plot([1.35, 2.65], [4.95, ty], color='#64748b', linewidth=1.2)
    # Lines User
    for ty in [5.15, 4.45, 3.7, 3.0, 2.3, 1.6]:
        ax.plot([1.35, 2.65], [2.55, ty], color='#1d4ed8', linewidth=1.2)
    # Lines Admin
    for ty in [5.15, 0.85]:
        ax.plot([8.65, 7.35], [2.55, ty], color='#b91c1c', linewidth=1.2)

    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, 'hinh_3_2.png'), dpi=220, bbox_inches='tight', facecolor='white')
    plt.close()


def gen_hinh_3_3():
    """Hinh 3.3: So do ERD (5 collections MongoDB)."""
    fig, ax = plt.subplots(figsize=(10.2, 6.2), dpi=220)
    ax.set_xlim(0, 10.5)
    ax.set_ylim(0, 6.6)
    ax.axis('off')

    ax.text(5.25, 6.35, 'SƠ ĐỒ THỰC THỂ LIÊN KẾT (ERD) — CSDL MONGODB', ha='center', va='center',
            fontsize=11.5, fontweight='bold', color='#0f172a')

    def draw_entity(x, y, w, h, title, fields, hdr_col='#1e3a8a'):
        outer = FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.08",
                               facecolor='white', edgecolor=hdr_col, linewidth=1.6)
        ax.add_patch(outer)
        hdr = FancyBboxPatch((x, y + h - 0.42), w, 0.42, boxstyle="round,pad=0.02,rounding_size=0.06",
                             facecolor=hdr_col, edgecolor=hdr_col, linewidth=1.0)
        ax.add_patch(hdr)
        ax.text(x + w / 2, y + h - 0.21, title, ha='center', va='center', fontsize=9.2, fontweight='bold', color='white')
        body = '\n'.join(fields)
        ax.text(x + 0.12, y + h - 0.56, body, ha='left', va='top', fontsize=7.6, color='#1e293b', family='monospace')

    draw_entity(0.25, 3.2, 2.9, 2.8, 'users', [
        'PK _id: ObjectId',
        '   name: String',
        'UQ email: String',
        '   passwordHash: String',
        '   role: user | admin',
        '   twoFactorEnabled: Bool',
        '   twoFactorSecret: String',
        '   storageUsed: Number',
        '   storageQuota: Number',
        '   isActive: Boolean',
        '   refreshTokens: Array',
    ], '#1d4ed8')

    draw_entity(3.8, 3.0, 3.0, 3.0, 'files', [
        'PK _id: ObjectId',
        '   name: String',
        '   type: file | folder',
        '   mimeType: String',
        '   size: Number',
        'FK owner -> users._id',
        'FK parentFolder -> files._id',
        '   storageKey: UUID.enc',
        '   encryption: {iv, authTag,',
        '     encryptedDek, dekIv...}',
        '   sha256: String',
        '   isTrashed: Boolean',
    ], '#0f766e')

    draw_entity(7.45, 3.8, 2.8, 2.2, 'shares', [
        'PK _id: ObjectId',
        'FK file -> files._id',
        'FK owner -> users._id',
        'FK sharedWith -> users._id',
        '   permission: viewer|editor',
        '   createdAt: Date',
        '   (Unique: file+sharedWith)',
    ], '#b45309')

    draw_entity(7.45, 0.65, 2.8, 2.55, 'shareLinks', [
        'PK _id: ObjectId',
        'FK file -> files._id',
        'FK createdBy -> users._id',
        'UQ token: String',
        '   passwordHash: String',
        '   expiresAt: Date',
        '   maxDownloads: Number',
        '   downloadCount: Number',
        '   isActive: Boolean',
    ], '#7c3aed')

    draw_entity(0.25, 0.4, 3.1, 2.35, 'auditLogs', [
        'PK _id: ObjectId',
        'FK user -> users._id',
        '   userEmail: String',
        '   action: String',
        '   resourceType: String',
        '   status: success|failure',
        '           |blocked',
        '   ipAddress: String',
        '   details: String',
    ], '#b91c1c')

    # Relationships
    draw_arrow(ax, 3.15, 4.7, 3.8, 4.7, '1 : N', color='#1d4ed8', fs=8.0, y_off=0.18)
    draw_arrow(ax, 6.8, 4.9, 7.45, 4.9, '1 : N', color='#b45309', fs=8.0, y_off=0.18)
    draw_arrow(ax, 6.8, 3.6, 7.45, 2.3, '1 : N', color='#7c3aed', fs=8.0, y_off=0.22)
    draw_arrow(ax, 1.7, 3.2, 1.7, 2.75, '1 : N', color='#b91c1c', fs=8.0, y_off=0.0)
    # Self-ref parentFolder
    ax.annotate('parentFolder (1:N)', xy=(5.3, 3.0), xytext=(5.3, 2.25),
                ha='center', fontsize=7.8, color='#0f766e',
                arrowprops=dict(arrowstyle='-|>', color='#0f766e', lw=1.3))

    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, 'hinh_3_3.png'), dpi=220, bbox_inches='tight', facecolor='white')
    plt.close()


def draw_sequence(filename, title, actors, steps):
    fig, ax = plt.subplots(figsize=(9.8, 5.5), dpi=220)
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 6.0)
    ax.axis('off')
    ax.text(5, 5.75, title, ha='center', va='center', fontsize=11.0, fontweight='bold', color='#0f172a')

    xs = [1.2 + i * (7.6 / (len(actors) - 1)) for i in range(len(actors))]
    for x, label in zip(xs, actors):
        draw_box(ax, x - 0.95, 4.9, 1.9, 0.55, label, fc='#1e3a8a', ec='#1e3a8a', tc='white', fs=8.8)
        ax.plot([x, x], [0.35, 4.9], color='#94a3b8', linestyle='--', linewidth=1.3)

    n = len(steps)
    top_y = 4.5
    gap = 4.0 / max(n, 1)
    for idx, (s_idx, e_idx, text, col, ls) in enumerate(steps):
        y = top_y - idx * gap
        draw_arrow(ax, xs[s_idx], y, xs[e_idx], y, text, color=col, ls=ls, fs=7.9, y_off=0.14)

    plt.tight_layout()
    plt.savefig(os.path.join(OUT_DIR, filename), dpi=220, bbox_inches='tight', facecolor='white')
    plt.close()


def gen_hinh_3_4():
    draw_sequence(
        'hinh_3_4.png',
        'BIỂU ĐỒ TUẦN TỰ — ĐĂNG NHẬP CÓ XÁC THỰC 2FA TOTP',
        ['Người dùng\n(Client)', 'Middleware\n(RateLimit/NoSQL)', 'Auth Controller\n(API Server)', 'MongoDB\n(users & logs)'],
        [
            (0, 1, '1. POST /api/auth/login {email, password}', '#1d4ed8', '-'),
            (1, 2, '2. Kiểm tra Rate Limit (<=5/phút) & Chặn $ne', '#0f766e', '-'),
            (2, 3, '3. Tìm user & kiểm tra bcrypt.compare()', '#0f766e', '-'),
            (3, 2, '4. Hợp lệ, phát hiện twoFactorEnabled = true', '#0f766e', '--'),
            (2, 0, '5. Trả về {requires2FA: true, tempToken (5m)}', '#b45309', '--'),
            (0, 2, '6. POST /api/auth/verify-2fa {tempToken, code 6 số}', '#1d4ed8', '-'),
            (2, 3, '7. Xác minh TOTP (otplib) & ghi AuditLog', '#0f766e', '-'),
            (2, 0, '8. Trả accessToken + Cookie httpOnly refreshToken', '#15803d', '--'),
        ]
    )


def gen_hinh_3_5():
    draw_sequence(
        'hinh_3_5.png',
        'BIỂU ĐỒ TUẦN TỰ — UPLOAD TẬP TIN VÀ MÃ HÓA AES-256-GCM',
        ['Người dùng\n(Client)', 'API Server\n(Multer + Validator)', 'Crypto Engine\n(AES-256-GCM)', 'MongoDB &\nStorage Volume'],
        [
            (0, 1, '1. POST /api/files/upload (Bearer JWT + multipart)', '#1d4ed8', '-'),
            (1, 1, '2. Kiểm tra Path Traversal, Whitelist, Magic Bytes', '#b91c1c', '-'),
            (1, 3, '3. Kiểm tra hạn mức dung lượng (storageUsed <= Quota)', '#0f766e', '-'),
            (1, 2, '4. Làm sạch tên file (XSS) & gửi buffer mã hóa', '#7c3aed', '-'),
            (2, 2, '5. Sinh DEK 256-bit + IV, mã hóa file & bọc DEK bằng KEK', '#7c3aed', '-'),
            (2, 3, '6. Ghi ciphertext vào <uuid>.enc trong Docker Volume', '#dc2626', '-'),
            (1, 3, '7. Lưu metadata (IV, authTag, wrappedDEK) & AuditLog', '#0f766e', '-'),
            (1, 0, '8. Trả 201 Created kèm metadata tập tin', '#15803d', '--'),
        ]
    )


def gen_hinh_3_6():
    draw_sequence(
        'hinh_3_6.png',
        'BIỂU ĐỒ TUẦN TỰ — TẠO VÀ TRUY CẬP LINK CHIA SẺ CÔNG KHAI',
        ['Chủ sở hữu\n(Owner)', 'API Server\n(Share Controller)', 'MongoDB\n(shareLinks)', 'Khách\n(Guest)'],
        [
            (0, 1, '1. POST /api/shares/link {fileId, pass, expire, maxDL}', '#1d4ed8', '-'),
            (1, 2, '2. Sinh token 24B ngẫu nhiên, băm bcrypt(pass) & lưu DB', '#0f766e', '-'),
            (1, 0, '3. Trả về đường dẫn /share/<token>', '#15803d', '--'),
            (3, 1, '4. GET /api/shares/public/<token>', '#7c3aed', '-'),
            (1, 2, '5. Kiểm tra isActive, expiresAt, downloadCount < maxDL', '#0f766e', '-'),
            (3, 1, '6. POST /api/shares/public/<token>/download {password}', '#7c3aed', '-'),
            (1, 2, '7. Xác minh mật khẩu, tăng downloadCount & ghi AuditLog', '#b45309', '-'),
            (1, 3, '8. Giải mã AES-256-GCM & trả luồng file (nosniff)', '#15803d', '--'),
        ]
    )


if __name__ == '__main__':
    gen_hinh_2_1()
    gen_hinh_2_2()
    gen_hinh_3_1()
    gen_hinh_3_2()
    gen_hinh_3_3()
    gen_hinh_3_4()
    gen_hinh_3_5()
    gen_hinh_3_6()
    print(f'Generated 8 diagrams in {OUT_DIR}')
