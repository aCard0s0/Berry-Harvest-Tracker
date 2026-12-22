import { useEffect, useRef, type ReactNode } from "react";
import { Download } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import JsBarcode from "jsbarcode";
import { Modal } from "@/components/Modal";
import { downloadSvgAsPng } from "@/lib/export-image";

type BadgeData = { id: string; name: string };

/**
 * Shared frame for printable worker badges. Deliberately pure black on white
 * (not theme colours): scanners need maximum contrast.
 */
function BadgeModal({
  data,
  onClose,
  onDownload,
  children,
}: {
  data: BadgeData;
  onClose: () => void;
  onDownload: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      onClose={onClose}
      dismissOnBackdrop
      aria-label={`Cartão de ${data.name}`}
      className="bg-white text-black max-w-sm rounded-3xl p-8 text-center flex flex-col items-center"
      overlayClassName="bg-black/80 backdrop-blur-md"
    >
      <h2 className="text-3xl font-display font-black mb-1">{data.name}</h2>
      <p className="text-neutral-500 font-mono text-lg mb-8 tracking-widest">{data.id}</p>
      <div className="bg-white p-4 border-4 border-neutral-100 rounded-2xl mb-8">{children}</div>
      <div className="flex gap-3 w-full">
        <button onClick={onClose} className="flex-1 py-4 bg-neutral-100 text-neutral-800 font-bold rounded-xl hover:bg-neutral-200 transition-colors">
          Fechar
        </button>
        <button onClick={onDownload} className="flex-1 py-4 bg-black text-white font-bold rounded-xl hover:bg-neutral-800 transition-colors flex items-center justify-center gap-2">
          <Download className="w-4 h-4" /> Exportar
        </button>
      </div>
    </Modal>
  );
}

export function QRModal({ data, onClose }: { data: BadgeData; onClose: () => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  return (
    <BadgeModal
      data={data}
      onClose={onClose}
      onDownload={() => svgRef.current && downloadSvgAsPng(svgRef.current, `qr-${data.id}.png`, 200, 200)}
    >
      <QRCodeSVG ref={svgRef} value={data.id} size={200} level="H" />
    </BadgeModal>
  );
}

export function BarcodeModal({ data, onClose }: { data: BadgeData; onClose: () => void }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || !data.id) return;
    JsBarcode(svgRef.current, data.id, {
      format: "CODE128",
      width: 2,
      height: 60,
      displayValue: true,
      fontSize: 16,
      font: "monospace",
      margin: 10,
    });
  }, [data.id]);

  return (
    <BadgeModal
      data={data}
      onClose={onClose}
      onDownload={() => svgRef.current && downloadSvgAsPng(svgRef.current, `barcode-${data.id}.png`, 300, 120)}
    >
      <svg ref={svgRef} className="w-full" />
    </BadgeModal>
  );
}
