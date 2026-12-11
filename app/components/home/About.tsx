import Link from "next/link";

/** Slot A1, built by scripts/encode-about.mjs: 4:5 at 480 and 800 wide. */
const PORTRAIT = (ext: "avif" | "webp") => `/media/about/portrait-480.${ext} 480w, /media/about/portrait-800.${ext} 800w`;
/** Grid column from 768px (about 45% of the 1240px row), else up to 360px. */
const PORTRAIT_SIZES = "(min-width: 768px) min(42vw, 520px), 360px";

const FACTS = [
  { title: "Networking first", text: "Cameras and smart devices on a properly set up network" },
  { title: "Start to finish", text: "The person who quotes your job is the person who installs it" },
  { title: "Local", text: "Based in Hudson County" },
  { title: "Explained clearly", text: "English and Spanish" },
];

export default function About() {
  return (
    <section id="about" aria-labelledby="about-title" className="bg-night-band px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]">
      <div className="mx-auto grid max-w-[1240px] items-center gap-[clamp(20px,4vw,56px)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        {/* Slot A1: the installer's portrait (design/MEDIA.md), shown as a portrait, not as a job photo.
            4:5 everywhere: on phones a smaller image above the text, so the face is never cropped. */}
        <figure className="max-w-[360px] md:max-w-none">
          <picture>
            <source type="image/avif" srcSet={PORTRAIT("avif")} sizes={PORTRAIT_SIZES} />
            <source type="image/webp" srcSet={PORTRAIT("webp")} sizes={PORTRAIT_SIZES} />
            <img
              src="/media/about/portrait-480.webp"
              alt="W. Lojano, installer and network technician at Hudson Smart Installs"
              width={800}
              height={1000}
              loading="lazy"
              decoding="async"
              className="aspect-[4/5] h-auto w-full rounded-[20px] border border-night-line bg-night-panel object-cover"
            />
          </picture>
          <figcaption className="mt-2.5 text-sm text-night-muted">W. Lojano, installer &amp; network technician</figcaption>
        </figure>
        <div>
          <h2 id="about-title" className="h2-display">Your installer is also a tech</h2>
          <p className="lede">
            Every job is handled by a Computer Science student with hands-on experience in structured cabling, networking
            and security systems. That mix of field work and technical training is why the systems we install are tidy,
            secure and set up the right way, not just mounted on a wall.
          </p>
          <ul className="mt-6 grid grid-cols-2 gap-3">
            {FACTS.map((fact) => (
              <li key={fact.title} className="rounded-[14px] border border-night-line bg-night-panel px-4 py-3.5">
                <b className="block font-display text-lg">{fact.title}</b>
                <span className="text-sm text-night-muted">{fact.text}</span>
              </li>
            ))}
          </ul>
          <Link href="/about" className="mt-5 inline-block text-[15px] text-signal hover:underline">
            More about how I work
          </Link>
        </div>
      </div>
    </section>
  );
}
