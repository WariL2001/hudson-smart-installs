/**
 * Clearly labeled placeholder for media that does not exist yet. It reserves the final aspect
 * ratio (no layout shift when the real file lands) and names the slot listed in design/MEDIA.md.
 * Purely decorative: it is aria-hidden, so the label is never read as page content.
 */
export default function MediaSlot({
  slot,
  label,
  source,
  ratio,
  tone = "dark",
  className = "",
}: {
  slot: string;
  label: string;
  source: "Higgsfield" | "Real photo";
  ratio?: string;
  tone?: "dark" | "lit";
  className?: string;
}) {
  const surface =
    tone === "lit"
      ? "bg-[radial-gradient(ellipse_at_30%_40%,#ffcf6b66,transparent_55%),radial-gradient(ellipse_at_75%_60%,#ffcf6b44,transparent_50%),linear-gradient(160deg,#2c4a63,#173a55)] text-[#fff3d6]"
      : "bg-[repeating-linear-gradient(135deg,#132a3d_0_14px,#11263a_14px_28px)] text-night-muted";
  return (
    <div
      aria-hidden="true"
      data-media-slot={slot}
      style={ratio ? { aspectRatio: ratio } : undefined}
      className={`grid place-items-center rounded-[inherit] border border-dashed border-night-line p-4 text-center ${surface} ${className}`}
    >
      <span className="text-sm leading-snug">
        <span className="block font-semibold">
          {slot} · {label}
        </span>
        <span className="block opacity-80">Placeholder · {source}</span>
      </span>
    </div>
  );
}
