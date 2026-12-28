const tones = {
  Present: 'success',
  Approved: 'success',
  Active: 'success',
  Absent: 'danger',
  Rejected: 'danger',
  Disabled: 'secondary',
  Inactive: 'secondary',
  Cancelled: 'secondary',
  Pending: 'warning',
  'Half Day': 'info',
  Leave: 'primary'
};

export default function StatusBadge({ value }) {
  const tone = tones[value] || 'secondary';
  return <span className={`status-badge status-${tone}`}>{value || '—'}</span>;
}
