import { getQuestionPoolStats } from '@/actions/admin.actions';
import QuestionUploader from '@/components/admin/QuestionUploader';

export default async function AdminQuestionsPage() {
  const poolStats = await getQuestionPoolStats();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Universal Question Bank</h1>
        <p className="text-xs text-zinc-400 mt-1">
          Upload Easy and Hard MCQs. Hard questions are permanently locked once attempted so every player gets unique Hard questions.
        </p>
      </div>

      <QuestionUploader initialStats={poolStats} />
    </div>
  );
}