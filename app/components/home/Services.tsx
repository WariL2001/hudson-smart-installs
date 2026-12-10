import Link from "next/link";
import SectionImage from "./SectionImage";

const SERVICES = [
  {
    title: "Security cameras",
    text: "Cameras placed to cover entrances, driveway and yard, recording on a local NVR you own.",
    href: "/services#security-cameras",
    image: "cameras",
    alt: "Illustration: a white dome security camera mounted on a brick wall beside a lit window at dusk.",
  },
  {
    title: "Structured cabling",
    text: "Cat6 to every camera, TV and access point, labeled and tested back to one tidy rack.",
    href: "/services#data-cabling",
    image: "cabling",
    alt: "Illustration: a wall-mounted network rack with neatly bundled blue Cat6 cables and a patch panel.",
  },
  {
    title: "Smart home",
    text: "Lights, thermostat and scenes that work together, set up so the whole family can use them.",
    href: "/services#smart-home",
    image: "smart-home",
    alt: "Illustration: a warmly lit living room at night with a smart thermostat on the wall.",
  },
  {
    title: "Access control",
    text: "Keypads, smart locks and video doorbells. Give codes to family or staff, take them back anytime.",
    href: "/services#access-control",
    image: "access-control",
    alt: "Illustration: a front door at night with a glowing keypad lock and a video doorbell.",
  },
  {
    title: "TV mounting",
    text: "Level, anchored into studs, cables hidden. Soundbar and streaming box set up before I leave.",
    href: "/services#tv-mounting",
    image: "tv-mounting",
    alt: "Illustration: a wall-mounted TV above a low console in a dim living room, no cables visible.",
  },
] as const;

/** "What I install": one card per service, linking to its section on /services. */
export default function Services() {
  return (
    <section id="services" aria-labelledby="services-title" className="bg-night-ink px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]">
      <div className="mx-auto max-w-[1240px]">
        <h2 id="services-title" className="h2-display">What I install</h2>
        <p className="lede">Five services, each done start to finish by the same person.</p>
        <ul className="mt-9 flex flex-wrap justify-center gap-[clamp(16px,2.4vw,28px)]">
          {SERVICES.map((s) => (
            <li
              key={s.title}
              className="flex w-full flex-col overflow-hidden rounded-[18px] border border-night-line bg-night-panel sm:w-[calc((100%-clamp(16px,2.4vw,28px))/2)] lg:w-[calc((100%-2*clamp(16px,2.4vw,28px))/3)]"
            >
              <SectionImage name={s.image} alt={s.alt} sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw" />
              <div className="flex flex-1 flex-col p-5">
                <h3 className="font-display text-xl font-extrabold">{s.title}</h3>
                <p className="mt-2 text-[15px] text-night-muted">{s.text}</p>
                <Link href={s.href} className="mt-auto pt-4 text-[15px] font-semibold text-signal underline-offset-2 hover:underline">
                  {s.title} details<span aria-hidden="true"> →</span>
                </Link>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[13px] text-night-muted">Images are illustrations, not photos of customer installs.</p>
      </div>
    </section>
  );
}
