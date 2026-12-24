import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import api from '../api/client';

export default function JigsawCaptcha({ onChange }) {
  const canvasRef = useRef(null);
  const bgImgRef = useRef(null);
  const pieceImgRef = useRef(null);

  const [challenge, setChallenge] = useState(null);
  const [sliderX, setSliderX] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const drawCanvas = (ch, x) => {
    const canvas = canvasRef.current;
    if (!canvas || !ch) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, ch.width, ch.height);
    if (bgImgRef.current?.complete) {
      ctx.drawImage(bgImgRef.current, 0, 0, ch.width, ch.height);
    }
    if (pieceImgRef.current?.complete) {
      ctx.drawImage(pieceImgRef.current, x, ch.targetY, ch.pieceSize, ch.pieceSize);
    }
  };

  const loadChallenge = async () => {
    setLoading(true);
    setError('');
    setSliderX(0);
    try {
      const { data } = await api.get('/auth/captcha/challenge');
      setChallenge(data);
      onChange?.({ token: data.token, x: 0 });

      const bg = new Image();
      const piece = new Image();
      let loaded = 0;
      const onLoad = () => {
        loaded += 1;
        if (loaded === 2) drawCanvas(data, 0);
      };
      bg.onload = onLoad;
      piece.onload = onLoad;
      bg.src = data.bgImage;
      piece.src = data.pieceImage;
      bgImgRef.current = bg;
      pieceImgRef.current = piece;
    } catch {
      setError('Không thể tải Captcha.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChallenge();
  }, []);

  const handleSlide = (e) => {
    const nextX = Number(e.target.value);
    setSliderX(nextX);
    if (challenge) {
      drawCanvas(challenge, nextX);
      onChange?.({ token: challenge.token, x: nextX });
    }
  };

  const maxX = challenge ? challenge.width - challenge.pieceSize : 256;

  return (
    <div style={{ marginBottom: 14, padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, fontSize: 12, fontWeight: 600 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <ShieldCheck size={14} color="var(--primary)" /> Captcha ghép mảnh (HMAC-SHA256)
        </span>
        <button type="button" className="btn btn-ghost" style={{ padding: '2px 6px', fontSize: 12 }} onClick={loadChallenge}>
          <RefreshCw size={13} /> Đổi hình
        </button>
      </div>

      {error && <div className="alert alert-error" style={{ padding: 8, fontSize: 12 }}>{error}</div>}

      <div style={{ textAlign: 'center' }}>
        <canvas
          ref={canvasRef}
          width={challenge?.width || 300}
          height={challenge?.height || 150}
          style={{ width: '100%', maxWidth: 300, height: 'auto', borderRadius: 8, border: '1px solid var(--border)', display: 'block', margin: '0 auto' }}
        />
      </div>

      <div style={{ marginTop: 8 }}>
        <input
          type="range"
          min={0}
          max={maxX}
          value={sliderX}
          onChange={handleSlide}
          disabled={loading}
          style={{ width: '100%', cursor: 'pointer' }}
        />
        <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
          Kéo thanh trượt để khớp mảnh ghép vào khung trống (sai số ±7px)
        </div>
      </div>
    </div>
  );
}
