/**
 * A 4:3 illustration from public/media/sections (scripts/encode-sections.mjs), pre-encoded as
 * AVIF + WebP at 720 and 1200 px. Lazy-loaded with its aspect ratio reserved, so no layout shift.
 * These are Higgsfield illustrations (design/MEDIA.md): never caption them as customer jobs.
 */
export default function SectionImage({
  name,
  alt,
  sizes,
  className = "",
}: {
  name: string;
  alt: string;
  /** Rendered width, for picking 720 or 1200 (e.g. "(min-width: 1024px) 380px, 100vw"). */
  sizes: string;
  className?: string;
}) {
  const set = (ext: string) => `/media/sections/${name}-720.${ext} 720w, /media/sections/${name}-1200.${ext} 1200w`;
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={set("webp")} sizes={sizes} />
      <img
        src={`/media/sections/${name}-720.webp`}
        alt={alt}
        width={1200}
        height={900}
        loading="lazy"
        decoding="async"
        className={`aspect-[4/3] w-full object-cover ${className}`}
      />
    </picture>
  );
}
