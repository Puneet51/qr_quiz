import { getAdminQuizzes } from '@/actions/admin.actions';
import QuizManager from '@/components/admin/QuizManager';

export default async function AdminQuizzesPage() {
  const quizzes = await getAdminQuizzes();
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  return <QuizManager initialQuizzes={quizzes} appBaseUrl={baseUrl} />;
}