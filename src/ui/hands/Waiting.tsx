import { Spinner } from '@/ui/kit';
import './hands.css';

/** While the hands are read from the device. Shows itself only when that takes longer than usual. */
export const Waiting = () => (
  <div className="hh-waiting">
    <Spinner size={28} label="Loading your hands" />
  </div>
);
