/**
 * 画像（JPEG）を1ページに1枚ずつ貼った PDF を作る（仕様書 13.4.1）。
 * 文字は画像の中に描いてあるので、フォントを埋め込まなくてよい（ライブラリも使わない）。
 */
export interface PdfImagePage {
  /** JPEG のバイト列 */
  jpeg: Uint8Array;
  /** 画像の画素数 */
  width: number;
  height: number;
}

/** A4 の幅（ポイント） */
export const A4_WIDTH_PT = 595.28;

export function makeImagePdf(
  pages: readonly PdfImagePage[],
  pageWidthPt = A4_WIDTH_PT,
): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (b: Uint8Array | string) => {
    const bytes = typeof b === "string" ? enc.encode(b) : b;
    chunks.push(bytes);
    length += bytes.length;
  };
  const obj = (id: number, body: () => void) => {
    offsets[id] = length;
    push(`${id} 0 obj\n`);
    body();
    push("\nendobj\n");
  };

  // 1: カタログ、2: ページの一覧、以降はページごとに ページ・画像・中身 の3つ
  const pageIds = pages.map((_, i) => 3 + i * 3);
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () =>
    push(
      `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    ),
  );
  pages.forEach((p, i) => {
    const id = pageIds[i]!;
    const w = pageWidthPt;
    const h = (pageWidthPt * p.height) / p.width;
    const fmt = (v: number) => v.toFixed(2);
    obj(id, () =>
      push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(w)} ${fmt(h)}] /Resources << /XObject << /Im0 ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`,
      ),
    );
    obj(id + 1, () => {
      push(
        `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
      );
      push(p.jpeg);
      push("\nendstream");
    });
    const content = `q ${fmt(w)} 0 0 ${fmt(h)} 0 0 cm /Im0 Do Q`;
    obj(id + 2, () =>
      push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`),
    );
  });

  const count = 3 + pages.length * 3;
  const xref = length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++)
    push(`${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`);
  push(
    `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );

  const out = new Uint8Array(length);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}
