"use client";

import { useMemo } from "react";
import QRCode from "qrcode";

interface DynamicQrCodeProps {
  value: string;
  accentColor?: string;
  className?: string;
}

/**
 * Generates a real, phone-scannable SVG QR code matrix with high contrast.
 * Uses dark slate modules (#0F172A) for guaranteed camera readability while
 * tinting the 3 finder pattern centers with the active invoice accent color.
 */
export function DynamicQrCode({
  value,
  accentColor = "#06B6D4",
  className,
}: DynamicQrCodeProps) {
  const safeValue = value.trim() || "https://www.codenextit.com";

  const qr = useMemo(() => {
    try {
      const code = QRCode.create(safeValue, { errorCorrectionLevel: "M" });
      const size = code.modules.size;
      const data = code.modules.data;
      const paths: string[] = [];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (data[y * size + x]) {
            const isTopLeftCenter = x >= 2 && x <= 4 && y >= 2 && y <= 4;
            const isTopRightCenter = x >= size - 5 && x <= size - 3 && y >= 2 && y <= 4;
            const isBottomLeftCenter = x >= 2 && x <= 4 && y >= size - 5 && y <= size - 3;
            if (!isTopLeftCenter && !isTopRightCenter && !isBottomLeftCenter) {
              paths.push(`M${x},${y}h1v1h-1z`);
            }
          }
        }
      }
      return { size, pathD: paths.join("") };
    } catch {
      return null;
    }
  }, [safeValue]);

  if (!qr) return null;

  const { size, pathD } = qr;
  const isWhite = accentColor.toLowerCase() === "#ffffff";
  const finderFill = isWhite ? "#0F172A" : accentColor;

  return (
    <svg
      viewBox={`-1.5 -1.5 ${size + 3} ${size + 3}`}
      className={className}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR code for ${safeValue}`}
    >
      <rect x="-1.5" y="-1.5" width={size + 3} height={size + 3} fill="#FFFFFF" />
      <path d={pathD} fill="#0F172A" />
      {/* Theme-tinted finder centers for polished brand styling while staying scannable */}
      <rect x="2" y="2" width="3" height="3" fill={finderFill} />
      <rect x={size - 5} y="2" width="3" height="3" fill={finderFill} />
      <rect x="2" y={size - 5} width="3" height="3" fill={finderFill} />
    </svg>
  );
}
