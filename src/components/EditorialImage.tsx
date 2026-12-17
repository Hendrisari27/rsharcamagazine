import React, {useState} from 'react';
import {BookOpen} from 'lucide-react';
import {resolveBundledImage} from '../data/magazineEdition';

interface EditorialImageProps {
  src?: string;
  alt?: string;
  fallbackTitle: string;
  className?: string;
  imgClassName?: string;
  /** Gambar utama di layar pertama (mis. sampul): diunduh lebih dulu. */
  priority?: boolean;
}

export const EditorialImage: React.FC<EditorialImageProps> = ({
  src,
  alt,
  fallbackTitle,
  className = '',
  imgClassName = 'h-full w-full object-cover',
  priority = false,
}) => {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EBE6DF] via-[#E2DCD2] to-[#D6CEBE] p-6 text-center ${className}`}
      >
        <BookOpen className="h-8 w-8 text-[#14532D]/60 mb-2" aria-hidden="true" />
        <p className="font-editorial text-sm font-medium text-stone-700 max-w-[22ch]">
          {fallbackTitle}
        </p>
        <p className="mt-1 text-xs text-stone-500">Arsip Editorial RS Hermina Arcamanik</p>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-[#EBE6DF] ${className}`}>
      <img
        src={resolveBundledImage(src)}
        alt={alt || fallbackTitle}
        referrerPolicy="no-referrer"
        loading="eager"
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onError={() => setHasError(true)}
        className={imgClassName}
      />
    </div>
  );
};
