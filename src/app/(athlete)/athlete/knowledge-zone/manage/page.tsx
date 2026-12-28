import { redirect } from 'next/navigation';

/** Articles are written in the trainer panel; this address only used to show a mock-up. */
export default function ManageArticlesPage() {
  redirect('/trainer/knowledge-zone/manage');
}
