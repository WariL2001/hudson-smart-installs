import PlannerBoard from "./PlannerBoard";

export default function CameraPlanner() {
  return (
    <section id="planner" aria-labelledby="planner-title" className="bg-night-band px-4 py-[clamp(48px,7vw,104px)] text-night-text md:px-[5vw]">
      <div className="mx-auto max-w-[1240px]">
        <h2 id="planner-title" className="h2-display">Plan your cameras before I arrive</h2>
        <p className="lede">
          Drag a camera to move it, drag its small dot to aim it. Red shading is ground no camera sees. When it
          looks right, send the plan with your quote request.
        </p>
        <PlannerBoard />
      </div>
    </section>
  );
}
