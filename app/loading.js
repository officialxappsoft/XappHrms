export default function Loading() {
  return (
    <div className="wrap" style={{ paddingTop: 28 }}>
      <div className="card" style={{ padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="nav-spinner" aria-hidden="true" />
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Loading page...</div>
            <div className="note" style={{ fontSize: 13 }}>
              Fetching latest workspace data.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
