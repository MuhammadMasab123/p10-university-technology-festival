import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import api from '../services/api';
import { formatDateTime } from '../utils/format';

// Every dashboard shows the stored festival clock.
export default function FestivalClock() {
  const [clock, setClock] = useState(null);
  useEffect(() => {
    api.get('/settings').then(({ data }) => setClock(data.festivalNow)).catch(() => {});
  }, []);
  if (!clock) return null;
  return (
    <p className="badge !px-4 !py-2 text-sm">
      <Clock size={16} /> Current festival time: {formatDateTime(clock)}
    </p>
  );
}
