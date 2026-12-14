// Milestone 1 shell. Screens (Title, Select, Arena, Result) arrive from milestone 3 onward.
export function App() {
  return (
    <main className="title">
      <p className="eyebrow">Milestone 1 · engine</p>
      <h1 className="logo">
        <span className="l1">RPS</span>
        <span className="l2">Throwdown</span>
      </h1>
      <p className="title-note">
        Strike beats grapple, grapple beats guard, guard beats strike. <b>First to three wins.</b>
      </p>
    </main>
  );
}
