/** The five install steps, shared by the server-rendered list and the animated stage. `alt` describes
 * the step's illustration (shown per step on phones). */
export const INSTALL_STEPS = [
  {
    title: "Structured cabling",
    text: "Cat6 runs from one tidy network point to every camera, TV and device. Labeled, tested, hidden in the walls.",
    href: "/services#data-cabling",
    alt: "Illustration: the house with network cabling run from one network panel to every room.",
  },
  {
    title: "Security cameras",
    text: "Placed to cover entrances, driveway and yard. Recording on a local NVR you own, viewable from your phone.",
    href: "/services#security-cameras",
    alt: "Illustration: the house with cameras on both corners and a video doorbell, their views covering the yard.",
  },
  {
    title: "Smart home",
    text: "Lights, thermostat and scenes that work together, set up so the whole family can use them.",
    href: "/services#smart-home",
    alt: "Illustration: the house with every room lit by smart ceiling lights and a smart thermostat on the wall.",
  },
  {
    title: "Access control",
    text: "Keypads, smart locks and video doorbells. Give codes to family or staff and take them back anytime.",
    href: "/services#access-control",
    alt: "Illustration: the house with a lit keypad next to the front door.",
  },
  {
    title: "TV mounting",
    text: "Level, anchored into studs, cables concealed. Soundbar and streaming box set up before I leave.",
    href: "/services#tv-mounting",
    alt: "Illustration: the finished house with a TV mounted on the living room wall.",
  },
] as const;
