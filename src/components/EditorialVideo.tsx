import React, {useState} from 'react';
import {Film, Play} from 'lucide-react';
import {parseVideoSource} from '../data/magazineEdition';

interface EditorialVideoProps {
  videoUrl?: string;
  title: string;
  caption?: string;
  isAnimationClone?: boolean;
  className?: string;
}

export const EditorialVideo: React.FC<EditorialVideoProps> = ({
  videoUrl,
  title,
  caption,
  isAnimationClone = false,
  className = '',
}) => {
  const [hasError, setHasError] = useState(false);
  const parsed = parseVideoSource(videoUrl);

  if (!parsed) return null;

  // During 3D flip leaf animations, render a crisp lightweight visual placeholder instead of mounting a live player
  if (isAnimationClone) {
    return (
      <div className={className}>
        <div className="flex aspect-video w-full flex-col items-center justify-center rounded-lg border border-stone-200 bg-stone-900 text-[#FBF9F5]">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-white/10">
            <Play className="h-5 w-5 fill-current" aria-hidden="true" />
          </div>
          <p className="mt-2 px-4 text-center font-editorial text-sm font-medium text-stone-100 line-clamp-1">
            {title}
          </p>
        </div>
        {caption && (
          <p className="mt-2 font-editorial text-xs italic text-stone-500">{caption}</p>
        )}
      </div>
    );
  }

  return (
    <figure className={className}>
      <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-stone-200 bg-stone-950">
        {hasError ? (
          <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-stone-300">
            <Film className="h-7 w-7 text-stone-400 mb-2" aria-hidden="true" />
            <p className="text-xs font-medium text-stone-200">
              Video tidak dapat diputar di peramban ini
            </p>
            <p className="mt-1 text-xs text-stone-400">
              Pastikan tautan video valid atau unggah berkas MP4/WebM.
            </p>
          </div>
        ) : parsed.kind === 'iframe' ? (
          <iframe
            src={parsed.embedUrl}
            title={`Video: ${title}`}
            className="h-full w-full border-0"
            allow="encrypted-media; picture-in-picture; fullscreen"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <video
            src={parsed.src}
            controls
            playsInline
            preload="metadata"
            onError={() => setHasError(true)}
            className="h-full w-full object-contain bg-stone-950"
          />
        )}
      </div>
      {caption && (
        <figcaption className="mt-2 font-editorial text-xs italic text-stone-500 leading-relaxed">
          {caption}
        </figcaption>
      )}
    </figure>
  );
};
