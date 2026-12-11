import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { resolveAssetUrl } from '../lib/apiBase';

interface MediaImageProps {
  src: string;
  alt: string;
  className?: string;
  draggable?: boolean;
}

export function MediaImage({ src, alt, className = '', draggable }: MediaImageProps) {
  const [failed, setFailed] = useState(false);
  const resolved = resolveAssetUrl(src);

  if (failed || !resolved) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#171A21] to-[#0E1014] text-neutral-400 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <ShieldCheck className="w-8 h-8 text-[#F5B800] mb-2" />
        <span className="text-xs font-medium text-neutral-300">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      draggable={draggable}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
