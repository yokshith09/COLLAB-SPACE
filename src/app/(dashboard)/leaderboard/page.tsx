import type mongoose from "mongoose";
import { connectDB } from "@/lib/mongoose";
import { User } from "@/lib/models";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { Trophy, Medal, Award } from "lucide-react";

interface LeaderboardUser {
  _id: mongoose.Types.ObjectId;
  name?: string;
  avatar?: string;
  points?: number;
  badges?: string[];
}

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  await connectDB();
  
  // Get top 50 users sorted by points
  const topUsers = (await User.find({ points: { $gt: 0 } })
    .select("name avatar points badges")
    .sort({ points: -1 })
    .limit(50)
    .lean()) as unknown as LeaderboardUser[];

  return (
    <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8">
      <div className="text-center space-y-3 pt-4 pb-2 sm:space-y-4 sm:pt-8 sm:pb-4">
        <h1 className="text-2xl font-bold tracking-tight flex items-center justify-center gap-2 sm:text-4xl sm:gap-3">
          <Trophy className="w-7 h-7 text-yellow-500 sm:w-10 sm:h-10" />
          Global Leaderboard
        </h1>
        <p className="text-muted-foreground text-base max-w-xl mx-auto sm:text-lg">
          Top contributors and most active members in the CollabSpace community.
        </p>
      </div>

      <div className="bg-card border rounded-2xl overflow-hidden shadow-sm">
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2.5 px-3 py-3 border-b bg-muted/50 font-semibold text-xs text-muted-foreground sm:gap-4 sm:p-4 sm:text-sm">
          <div className="w-8 text-center sm:w-12">Rank</div>
          <div>User</div>
          <div className="text-right pr-1 sm:pr-4">Points</div>
        </div>

        <div className="divide-y">
          {topUsers.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground italic">
              No points awarded yet. Start collaborating to climb the ranks!
            </div>
          ) : (
            topUsers.map((u, index) => {
              const isTop3 = index < 3;
              const userName = u.name || "Deleted User";
              const badges = u.badges || [];
              return (
                <div 
                  key={u._id.toString()} 
                  className={`grid grid-cols-[auto_1fr_auto] items-center gap-2.5 px-3 py-3 transition-colors hover:bg-muted/30 sm:gap-4 sm:p-4 ${isTop3 ? 'bg-primary/5' : ''}`}
                >
                  <div className="w-8 flex justify-center sm:w-12">
                    {index === 0 ? <Trophy className="w-5 h-5 text-yellow-500 sm:w-6 sm:h-6" /> :
                     index === 1 ? <Medal className="w-5 h-5 text-gray-400 sm:w-6 sm:h-6" /> :
                     index === 2 ? <Medal className="w-5 h-5 text-amber-600 sm:w-6 sm:h-6" /> :
                     <span className="font-mono text-muted-foreground text-sm sm:text-lg">{index + 1}</span>}
                  </div>
                  
                  <div className="flex items-center gap-2.5 min-w-0 sm:gap-4">
                    <Link href={`/profile/${u._id.toString()}`} className="shrink-0">
                      <Avatar className={`h-9 w-9 border-2 sm:h-12 sm:w-12 ${isTop3 ? 'border-primary/50' : 'border-transparent'}`}>
                        <AvatarImage src={u.avatar || ""} />
                        <AvatarFallback className={isTop3 ? 'bg-primary/10 text-primary font-bold' : ''}>
                          {userName[0] || "?"}
                        </AvatarFallback>
                      </Avatar>
                    </Link>
                    
                    <div className="min-w-0">
                      <Link href={`/profile/${u._id.toString()}`} className="hover:underline">
                        <h3 className="font-semibold text-sm truncate sm:text-lg">{userName}</h3>
                      </Link>
                      
                      <div className="flex flex-wrap gap-1 mt-1">
                        {badges.slice(0, 3).map((badge) => (
                          <Badge key={badge} variant="secondary" className="text-[10px] px-1.5 py-0">
                            <Award className="w-3 h-3 mr-1 text-primary/70" />
                            {badge}
                          </Badge>
                        ))}
                        {badges.length > 3 && (
                          <span className="text-[10px] text-muted-foreground ml-1">+{badges.length - 3}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <div className="text-right pr-1 sm:pr-4">
                    <div className="text-lg font-bold text-primary tabular-nums tracking-tight sm:text-2xl">
                      {u.points || 0}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
