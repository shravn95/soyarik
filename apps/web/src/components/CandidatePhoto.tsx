import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

interface CandidatePhotoProps {
  src: string | null | undefined;
  alt: string;
  nameEn?: string;
  category: "bride" | "groom";
  className?: string;
  imgClassName?: string;
  initialsClassName?: string;
  priority?: boolean;
}

function getInitials(nameEn: string | undefined, alt: string): string {
  const words = (nameEn ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ""}${words[words.length - 1]?.[0] ?? ""}`.toUpperCase();
  }
  if (words[0]) return words[0].slice(0, 2).toUpperCase();
  return alt.trim().slice(0, 2);
}

/**
 * Portrait-first candidate photo frame using `object-cover object-top` so faces
 * and foreheads are never clipped across card, deck, or modal aspect ratios.
 * Gracefully falls back to a soft palette initials surface when missing or failed.
 */
export function CandidatePhoto({
  src,
  alt,
  nameEn,
  category,
  className,
  imgClassName,
  initialsClassName,
  priority = false,
}: CandidatePhotoProps) {
  const resolvedSrc = src ? apiUrl(src) : null;
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [resolvedSrc]);

  const isBride = category === "bride";
  const showImage = Boolean(resolvedSrc && !failed);

  return (
    <div
      className={cn(
        "relative overflow-hidden",
        isBride
          ? "bg-gradient-to-br from-petal/85 via-petal/50 to-cream"
          : "bg-gradient-to-br from-aqua/85 via-aqua/50 to-cream",
        className
      )}
    >
      {showImage ? (
        <>
          {!loaded && (
            <div
              aria-hidden="true"
              className="absolute inset-0 animate-pulse bg-ink/5"
            />
          )}
          <img
            src={resolvedSrc!}
            alt={alt}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={cn(
              "h-full w-full object-cover object-top transition-opacity duration-300",
              loaded ? "opacity-100" : "opacity-0",
              imgClassName
            )}
          />
        </>
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <div
            className={cn(
              "flex h-20 w-20 items-center justify-center rounded-full border-4 border-white text-2xl font-extrabold tracking-tight text-white shadow-lg",
              isBride ? "bg-gradient-to-br from-berry to-accent" : "bg-brand",
              initialsClassName
            )}
          >
            {getInitials(nameEn, alt)}
          </div>
        </div>
      )}
    </div>
  );
}
