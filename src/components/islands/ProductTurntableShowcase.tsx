import React, { useState } from 'react';
import { optimizeCloudinaryUrl } from '../../utils/cloudinary';

export interface ProductTurntableShowcaseProps {
  imageUrl?: string;
  minerName: string;
  cooling: string;
  rackFormat?: string;
  releaseDate: string;
  lang?: 'de' | 'en';
}

const ProductTurntableShowcase: React.FC<ProductTurntableShowcaseProps> = ({
  imageUrl,
  minerName,
  cooling,
  rackFormat = 'Standalone',
  releaseDate,
  lang = 'de',
}) => {
  const isDe = lang === 'de';
  const [autoRotate, setAutoRotate] = useState(false);
  const [manualAngle, setManualAngle] = useState(165);
  const detailImageUrl = optimizeCloudinaryUrl(imageUrl, 800);

  const handleSliderChange = (nextDeg: number) => {
    setAutoRotate(false);
    setManualAngle((nextDeg + 360) % 360);
  };

  return (
    <div className="bg-white dark:bg-[#131C26] border nordic-border p-5 rounded-2xl shadow-xs flex flex-col">
      {/* Top Studio Header (Variant 3 Stitch Design) */}
      <div className="flex items-center justify-between text-xs font-mono mb-3 text-[#64748B] dark:text-[#94A3B8]">
        <span className="font-bold text-[#0F172A] dark:text-[#F1F5F9]">
          360° ROTARY TURNTABLE
        </span>
        <span className="bg-[#F6F8F7] dark:bg-[#0B1118] px-2 py-0.5 rounded border nordic-border text-[10px]">
          STUDIO ISOMETRIC · {cooling.toUpperCase()}
        </span>
      </div>

      {/* Studio Pedestal */}
      <div className="turntable-stage relative w-full min-h-[265px] bg-[#F6F8F7] dark:bg-[#0B1118] border nordic-border rounded-xl flex flex-col items-center justify-center p-6 overflow-hidden">
        {detailImageUrl ? (
          <>
            <img
              src={detailImageUrl}
              alt={minerName}
              width={400}
              height={240}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              style={
                autoRotate
                  ? undefined
                  : {
                      transform: `perspective(1100px) rotateX(4deg) rotateY(${manualAngle}deg)`,
                      transition: 'transform 120ms ease-out',
                    }
              }
              className={`${
                autoRotate ? 'animate-turntable-360' : ''
              } max-h-48 w-auto object-contain drop-shadow-[0_14px_24px_rgba(15,23,42,0.18)] relative z-10`}
            />
            <div className="turntable-pedestal-ring w-48 h-11 rounded-full -mt-3 pointer-events-none" />
          </>
        ) : (
          <div className="text-sm font-mono text-[#64748B]">
            {isDe ? 'Kein Produktbild hinterlegt' : 'No Hardware Image Available'}
          </div>
        )}

        {/* Bottom-Left Angle Readout (Variant 3 Stitch Design) */}
        <div className="absolute bottom-3 left-3 text-[10px] font-mono border nordic-border bg-white/90 dark:bg-[#131C26]/90 px-2.5 py-1 rounded-md text-[#64748B] dark:text-[#94A3B8] z-20">
          ANGLE:{' '}
          <span className="font-bold text-[#0F4C81] dark:text-[#38BDF8]">
            {autoRotate ? 'AUTO' : `${manualAngle}°`}
          </span>{' '}
          / 360°
        </div>

        {/* Bottom-Right Step & Auto Controls (Variant 3 Stitch Design) */}
        <div className="absolute bottom-3 right-3 flex items-center space-x-1 border nordic-border bg-white/90 dark:bg-[#131C26]/90 p-1 rounded-lg z-20">
          <button
            type="button"
            onClick={() => handleSliderChange(manualAngle - 30)}
            className="px-1.5 py-0.5 hover:text-[#0F4C81] dark:hover:text-[#38BDF8] text-[#64748B] text-xs font-mono cursor-pointer"
            title={isDe ? '-30° drehen' : 'Rotate -30°'}
          >
            ◄
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((prev) => !prev)}
            className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded transition-colors cursor-pointer ${
              autoRotate
                ? 'bg-[#0F4C81] text-white'
                : 'bg-[#F6F8F7] dark:bg-[#0B1118] text-[#0F172A] dark:text-[#F1F5F9]'
            }`}
          >
            {autoRotate ? 'AUTO' : isDe ? 'PAUSE' : 'PAUSED'}
          </button>
          <button
            type="button"
            onClick={() => handleSliderChange(manualAngle + 30)}
            className="px-1.5 py-0.5 hover:text-[#0F4C81] dark:hover:text-[#38BDF8] text-[#64748B] text-xs font-mono cursor-pointer"
            title={isDe ? '+30° drehen' : 'Rotate +30°'}
          >
            ►
          </button>
        </div>
      </div>

      {/* Angle Range Slider */}
      <div className="mt-4 flex items-center space-x-3 text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
        <span>0°</span>
        <input
          type="range"
          min="0"
          max="360"
          step="5"
          aria-label={isDe ? '360-Grad-Drehwinkel' : '360 degree rotation angle'}
          value={manualAngle}
          onChange={(e) => handleSliderChange(Number.parseInt(e.target.value, 10))}
          className="w-full accent-[#0F4C81] h-1.5 bg-slate-200 dark:bg-slate-800 rounded cursor-pointer"
        />
        <span>360°</span>
      </div>

      <div className="mt-3 pt-3 border-t nordic-border grid grid-cols-3 gap-2 text-center text-[11px] font-mono">
        <div>
          <span className="text-[#64748B] dark:text-[#94A3B8] block">{isDe ? 'Kühlung' : 'Cooling'}</span>
          <span className="text-[#0F172A] dark:text-[#F1F5F9] font-bold">{cooling}</span>
        </div>
        <div>
          <span className="text-[#64748B] dark:text-[#94A3B8] block">{isDe ? 'Bauform' : 'Form Factor'}</span>
          <span className="text-[#0F172A] dark:text-[#F1F5F9] font-bold">{rackFormat}</span>
        </div>
        <div>
          <span className="text-[#64748B] dark:text-[#94A3B8] block">Release</span>
          <span className="text-[#0F172A] dark:text-[#F1F5F9] font-bold">{releaseDate}</span>
        </div>
      </div>
    </div>
  );
};

export default ProductTurntableShowcase;
