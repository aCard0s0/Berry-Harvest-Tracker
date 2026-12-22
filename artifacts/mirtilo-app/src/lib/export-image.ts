// html-to-image and jsPDF are heavy and only needed when exporting, so they
// are loaded on demand instead of shipping in the main bundle.

/**
 * Render an off-screen element to a PNG data URL. The element is mounted
 * invisibly for the capture and always removed afterwards.
 */
export async function renderToPng(content: HTMLElement): Promise<string> {
  const container = document.createElement("div");
  Object.assign(container.style, {
    position: "fixed",
    top: "0",
    left: "0",
    zIndex: "-9999",
    pointerEvents: "none",
    opacity: "0",
  });
  document.body.appendChild(container);
  try {
    container.appendChild(content);
    // Give the browser a frame to lay the element out before capturing.
    await new Promise(resolve => setTimeout(resolve, 150));
    const { toPng } = await import("html-to-image");
    // Exports are styled with system fonts, so skip web-font embedding: it is
    // slow and cannot read the cross-origin Google Fonts stylesheet anyway.
    return await toPng(content, { pixelRatio: 2, backgroundColor: "#ffffff", skipFonts: true });
  } finally {
    container.remove();
  }
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  link.click();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Falha ao carregar imagem"));
    img.src = src;
  });
}

/** Save a PNG data URL as a single A4 portrait page, scaled to fit. */
export async function savePngAsPdf(
  dataUrl: string,
  filename: string,
  { margin = 10, align = "top" }: { margin?: number; align?: "top" | "center" } = {},
): Promise<void> {
  const [img, { jsPDF }] = await Promise.all([loadImage(dataUrl), import("jspdf")]);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const availW = pdf.internal.pageSize.getWidth() - margin * 2;
  const availH = pdf.internal.pageSize.getHeight() - margin * 2;
  const ratio = Math.min(availW / img.width, availH / img.height);
  const w = img.width * ratio;
  const h = img.height * ratio;
  const x = margin + (availW - w) / 2;
  const y = align === "center" ? margin + (availH - h) / 2 : margin;
  pdf.addImage(dataUrl, "PNG", x, y, w, h);
  pdf.save(filename);
}

/**
 * Rasterise an inline <svg> onto a white canvas and download it as PNG.
 * The image keeps the SVG's on-screen proportions and is exported at
 * `scale`× its displayed size so printed badges stay sharp.
 */
export function downloadSvgAsPng(svg: SVGElement, filename: string, scale = 4): void {
  const rect = svg.getBoundingClientRect();
  const width = Math.round(rect.width * scale);
  const height = Math.round(rect.height * scale);
  if (!width || !height) return;
  // Give the serialised copy explicit dimensions; class-based sizing (w-full)
  // does not survive outside the document.
  const clone = svg.cloneNode(true) as SVGElement;
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const svgData = new XMLSerializer().serializeToString(clone);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, width, height);
  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, 0, 0, width, height);
    downloadDataUrl(canvas.toDataURL("image/png"), filename);
  };
  img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
}

/** Create an element with inline styles — exports cannot rely on Tailwind. */
export function el(
  tag: string,
  styles: Partial<CSSStyleDeclaration> = {},
  text?: string,
): HTMLElement {
  const node = document.createElement(tag);
  Object.assign(node.style, styles);
  if (text !== undefined) node.textContent = text;
  return node;
}
