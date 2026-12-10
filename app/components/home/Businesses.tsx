import StreetIllustration from "./StreetIllustration";

const COLUMNS = [
  {
    title: "Homes",
    color: "var(--color-signal)",
    text: "Families, landlords and multi-unit buildings.",
    items: ["Cameras with phone viewing", "Wi-Fi that reaches every room", "Video doorbell and smart locks"],
  },
  {
    title: "Shops & restaurants",
    color: "var(--color-alert)",
    text: "Storefronts that need to see the register, the door and the back.",
    items: ["Cameras over register and entry", "Separate guest and business Wi-Fi", "Back door keypad for staff"],
  },
  {
    title: "Small offices",
    color: "var(--color-lamp)",
    text: "Teams of a few people up to a full floor.",
    items: ["Network cabling and patch panel", "Door access by code or card", "Conference room TV setup"],
  },
];

export default function Businesses() {
  return (
    <section id="business" aria-labelledby="business-title" className="bg-night-ink px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]">
      <div className="mx-auto max-w-[1240px]">
        <h2 id="business-title" className="h2-display">Homes, and the shop on the corner too</h2>
        <p className="lede">
          The same careful work for small local businesses: storefronts, restaurants, salons and offices. Nothing
          oversized, just systems sized to how you actually run the place.
        </p>
        <div className="mt-9 overflow-hidden rounded-[20px] border border-night-line bg-[#0b1926]">
          <StreetIllustration />
        </div>
        <div className="mt-7 grid gap-[clamp(16px,3vw,36px)] md:grid-cols-3">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h3 className="flex items-center gap-2.5 font-display text-xl font-extrabold">
                <i aria-hidden="true" className="size-3 shrink-0 rounded-[3px]" style={{ background: col.color }} />
                {col.title}
              </h3>
              <p className="mt-2 text-[15px] text-night-muted">{col.text}</p>
              <ul className="mt-2.5 list-disc pl-[18px] text-[15px] text-[#c6d5e0]">
                {col.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
