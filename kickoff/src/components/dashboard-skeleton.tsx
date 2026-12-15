export default function Loading() {
  return <div role="status" aria-label="Loading Kickoff">
    <div className="skeleton hero-skeleton" />
    <div className="dashboard-layout">
      <div><div className="skeleton filter-skeleton" /><div className="skeleton card-skeleton" /><div className="skeleton card-skeleton" /></div>
      <div className="skeleton card-skeleton" />
    </div>
  </div>;
}
