// الوقت الحالي كحالة تتحدث كل فترة (بدل استدعاء Date.now أثناء الرسم)
import { useEffect, useState } from 'react';

export function useNow(everyMs = 60000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}
