import { redirect } from 'next/navigation';

export default function GamificationPage() {
  redirect('/athlete/goals?tab=rewards');
}
