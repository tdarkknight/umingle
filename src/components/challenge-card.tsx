import { Clock, EyeOff, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CoinAmount } from "@/components/ui/coin";

const difficultyVariant = { EASY: "success", MEDIUM: "warning", HARD: "danger" } as const;

export type ChallengeSummary = {
  id: string;
  title: string;
  description: string;
  challengeType: "SHARED" | "SECRET";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  rewardCoins: number;
  rewardXp: number;
  durationSeconds: number;
};

export function ChallengeCard({ challenge }: { challenge: ChallengeSummary }) {
  const secret = challenge.challengeType === "SECRET";
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-white/[0.05] hover:shadow-[0_16px_40px_-16px_rgb(139_92_246_/_0.5)]">
      <div className="mb-2 flex items-center gap-2">
        <Badge variant={secret ? "primary" : "accent"}>
          {secret ? <EyeOff className="size-3" aria-hidden /> : <Users className="size-3" aria-hidden />}
          {secret ? "Secret" : "Shared"}
        </Badge>
        <Badge variant={difficultyVariant[challenge.difficulty]}>{challenge.difficulty.toLowerCase()}</Badge>
      </div>
      <h3 className="text-base font-semibold">{challenge.title}</h3>
      <p className="mt-1 flex-1 text-sm text-muted">{challenge.description}</p>
      <div className="mt-3 flex items-center justify-between text-sm">
        <CoinAmount amount={challenge.rewardCoins} />
        <span className="inline-flex items-center gap-1 text-muted">
          <Clock className="size-3.5" aria-hidden />
          {challenge.durationSeconds}s
        </span>
      </div>
    </article>
  );
}
