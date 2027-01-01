import { useLocation } from 'react-router-dom';
import { CreateWorkout } from '@/components/workouts/CreateWorkout';

export default function AthleteCreateWorkoutPage() {
  const from = (useLocation().state as { from?: string } | null)?.from;
  return <CreateWorkout redirectPath={from ?? '/athlete/workouts'} />;
}
