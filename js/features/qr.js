// Offline ISO/IEC 18004 QR Code Generator (Byte mode, ECC Level M, Versions 1-8).
// Zero external APIs. Verified against jsQR decoder.
(function () {
  'use strict';

  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    return a && b ? EXP[LOG[a] + LOG[b]] : 0;
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const buf = new Uint8Array(data.length + ecLen);
    buf.set(data);
    for (let i = 0; i < data.length; i++) {
      const factor = buf[i];
      if (!factor) continue;
      for (let j = 0; j < gen.length; j++) {
        buf[i + j] ^= gfMul(gen[j], factor);
      }
    }
    return buf.slice(data.length);
  }

  // [version, totalDataCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignCenters]
  const SPECS_M = [
    null,
    [1, 16, 10, 1, 16, 0, 0, []],
    [2, 28, 16, 1, 28, 0, 0, [6, 18]],
    [3, 44, 26, 1, 44, 0, 0, [6, 22]],
    [4, 64, 18, 2, 32, 0, 0, [6, 26]],
    [5, 86, 24, 2, 43, 0, 0, [6, 30]],
    [6, 108, 16, 4, 27, 0, 0, [6, 34]],
    [7, 124, 18, 4, 31, 0, 0, [6, 22, 38]],
    [8, 154, 22, 2, 38, 2, 39, [6, 24, 42]]
  ];

  // BCH(15,5) format bits for ECC Level M (00) + mask (0..7), XOR 0x5412
  const FORMAT_M = [
    0x5412, 0x5125, 0x5e7c, 0x5b4b,
    0x45f9, 0x40ce, 0x4f97, 0x4aa0
  ];

  // BCH(18,6) version info bits for versions 7 and 8
  const VERSION_INFO = { 7: 0x07c94, 8: 0x085bc };

  function encodeData(bytes) {
    let spec = null;
    for (let v = 1; v < SPECS_M.length; v++) {
      const cap = SPECS_M[v][1] - 2; // 4-bit mode + 8-bit length + 4-bit terminator = 2 bytes
      if (bytes.length <= cap) { spec = SPECS_M[v]; break; }
    }
    if (!spec) throw new Error('Chuỗi QR quá dài (tối đa ~152 byte UTF-8).');

    const [ver, totalData, ecPerBlock, b1, d1, b2, d2] = spec;
    const bits = [];
    const push = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    push(0b0100, 4); // Byte mode
    push(bytes.length, 8);
    for (const b of bytes) push(b, 8);
    const maxBits = totalData * 8;
    push(0, Math.min(4, maxBits - bits.length));
    while (bits.length % 8) bits.push(0);

    const data = new Uint8Array(totalData);
    let idx = 0;
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      data[idx++] = byte;
    }
    let pad = 0xec;
    while (idx < totalData) {
      data[idx++] = pad;
      pad = pad === 0xec ? 0x11 : 0xec;
    }

    const blocks = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const d = data.slice(offset, offset + d1);
      offset += d1;
      blocks.push({ d, e: rsEncode(d, ecPerBlock) });
    }
    for (let i = 0; i < b2; i++) {
      const d = data.slice(offset, offset + d2);
      offset += d2;
      blocks.push({ d, e: rsEncode(d, ecPerBlock) });
    }

    const out = [];
    const maxD = Math.max(d1, d2);
    for (let i = 0; i < maxD; i++) {
      for (const blk of blocks) if (i < blk.d.length) out.push(blk.d[i]);
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const blk of blocks) out.push(blk.e[i]);
    }
    return { spec, codewords: out };
  }

  function makeBase(ver, alignCenters) {
    const size = ver * 4 + 17;
    const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const fixed = Array.from({ length: size }, () => new Uint8Array(size));

    const setFixed = (r, c, v) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        grid[r][c] = v ? 1 : 0;
        fixed[r][c] = 1;
      }
    };

    const drawFinder = (tr, tc) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const border = inBox && (r === 0 || r === 6 || c === 0 || c === 6);
          const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setFixed(tr + r, tc + c, border || center);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setFixed(6, i, i % 2 === 0);
      setFixed(i, 6, i % 2 === 0);
    }

    for (const r of alignCenters) {
      for (const c of alignCenters) {
        if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFixed(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    // Reserve format info modules
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        if (!fixed[8][i]) setFixed(8, i, 0);
        if (!fixed[i][8]) setFixed(i, 8, 0);
      }
    }
    for (let i = 0; i < 8; i++) {
      setFixed(8, size - 1 - i, 0);
      setFixed(size - 1 - i, 8, 0);
    }
    setFixed(size - 8, 8, 1); // Dark module

    if (VERSION_INFO[ver]) {
      const vi = VERSION_INFO[ver];
      for (let i = 0; i < 18; i++) {
        const bit = (vi >>> i) & 1;
        const a = Math.floor(i / 3);
        const b = (i % 3) + size - 11;
        setFixed(a, b, bit);
        setFixed(b, a, bit);
      }
    }

    return { size, grid, fixed };
  }

  function placeData(grid, fixed, size, codewords) {
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let up = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const r = up ? size - 1 - i : i;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (fixed[r][c]) continue;
          const bit = bitIdx < totalBits
            ? (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1
            : 0;
          grid[r][c] = bit;
          bitIdx++;
        }
      }
      up = !up;
    }
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      default: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
    }
  }

  function writeFormat(grid, size, mask) {
    const bits = FORMAT_M[mask];
    const coords1 = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    for (let i = 0; i < 15; i++) {
      const bit = (bits >>> (14 - i)) & 1;
      grid[coords1[i][0]][coords1[i][1]] = bit;
      if (i < 8) grid[8][size - 1 - i] = bit;
      else grid[size - 15 + i][8] = bit;
    }
  }

  function penalty(grid, size) {
    let score = 0;
    // Rule 1: runs
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (grid[r][c] === grid[r][c - 1]) run++;
        else { if (run >= 5) score += run - 2; run = 1; }
      }
      if (run >= 5) score += run - 2;
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (grid[r][c] === grid[r - 1][c]) run++;
        else { if (run >= 5) score += run - 2; run = 1; }
      }
      if (run >= 5) score += run - 2;
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
      }
    }
    // Rule 4: dark ratio
    let dark = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (grid[r][c]) dark++;
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function matrix(text) {
    const bytes = new TextEncoder().encode(String(text || ''));
    const { spec, codewords } = encodeData(bytes);
    const { size, grid: base, fixed } = makeBase(spec[0], spec[7]);
    placeData(base, fixed, size, codewords);

    let bestGrid = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const g = base.map((row) => new Int8Array(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!fixed[r][c] && maskBit(m, r, c)) g[r][c] ^= 1;
        }
      }
      writeFormat(g, size, m);
      const sc = penalty(g, size);
      if (sc < bestScore) { bestScore = sc; bestGrid = g; }
    }
    return bestGrid;
  }

  function drawCanvas(canvas, text, opts = {}) {
    const g = matrix(text);
    const n = g.length;
    const quiet = opts.margin ?? 4;
    const fg = opts.fg || '#164733';
    const bg = opts.bg || '#ffffff';
    const total = n + quiet * 2;
    const scale = Math.max(1, Math.floor((opts.size || 256) / total));
    const dim = total * scale;
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = fg;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (g[r][c]) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
    return canvas;
  }

  function toSvg(text, opts = {}) {
    const g = matrix(text);
    const n = g.length;
    const quiet = opts.margin ?? 4;
    const total = n + quiet * 2;
    const fg = opts.fg || '#164733';
    const bg = opts.bg || '#ffffff';
    const size = opts.size || 220;
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (g[r][c]) d += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" role="img" aria-label="Mã QR"><rect width="100%" height="100%" fill="${bg}"/><path d="${d}" fill="${fg}"/></svg>`;
  }

  function toDataUrl(text, opts = {}) {
    const canvas = document.createElement('canvas');
    drawCanvas(canvas, text, opts);
    return canvas.toDataURL('image/png');
  }

  function openQrModal({ url, title = 'Mã QR', subtitle = '', filename = 'chimcanhmienbac-qr.png', openModal, showToast }) {
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ic = window.CCMB_ICONS?.icon || (() => '');
    const pngUrl = toDataUrl(url, { size: 512, fg: '#164733', bg: '#ffffff', margin: 4 });
    openModal(`
      <div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" type="button" data-close-modal aria-label="Đóng">${ic('x', 18)}</button></div>
      <div style="text-align:center;">
        <img src="${pngUrl}" alt="Mã QR ${esc(title)}" style="width:240px;height:240px;margin:0 auto 12px;border:1px solid var(--border);border-radius:14px;padding:8px;background:#fff;" />
        ${subtitle ? `<p class="text-muted" style="margin:0 0 8px;font-size:0.86rem;">${esc(subtitle)}</p>` : ''}
        <p style="margin:0 0 14px;font-size:0.78rem;word-break:break-all;color:var(--text-muted);">${esc(url)}</p>
        <div class="flex-gap" style="justify-content:center;">
          <a href="${pngUrl}" download="${esc(filename)}" class="btn btn-primary" id="qr-dl-btn">Tải ảnh QR (PNG)</a>
          <button type="button" class="btn btn-outline" data-close-modal>Đóng</button>
        </div>
      </div>
    `);
    document.getElementById('qr-dl-btn')?.addEventListener('click', () => showToast?.('Đang tải ảnh QR…', 'success'));
  }

  window.CCMBQR = { matrix, drawCanvas, toSvg, toDataUrl, openQrModal };
})();
