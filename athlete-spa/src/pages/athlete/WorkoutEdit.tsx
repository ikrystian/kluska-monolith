import { useParams } from 'react-router-dom';
import { EditWorkout } from '@/components/workouts/EditWorkout';

export default function AthleteEditWorkoutPage() {
  const { id } = useParams<{ id: string }>();
  // Keyed, so moving to another workout starts from its own values.
  return id ? <EditWorkout key={id} workoutId={id} redirectPath="/athlete/workouts" /> : null;
}
