import { User } from "./models";

const BADGES = {
  FIRST_PROJECT: { name: "First Project", threshold: 50 },
  TOP_CONTRIBUTOR: { name: "Top Contributor", threshold: 250 },
  TEAM_PLAYER: { name: "Team Player", threshold: 100 },
  MASTER: { name: "Collab Master", threshold: 1000 },
};

export const ACTION_POINTS = {
  PROJECT_COMPLETED: 50,
  APPLICATION_ACCEPTED: 20,
  PROFILE_COMPLETED: 10,
};

export async function awardPoints(userId: string, points: number) {
  if (!Number.isFinite(points) || points === 0) return;
  try {
    const updated = await User.findByIdAndUpdate(
      userId,
      { $inc: { points } },
      { new: true }
    );
    if (!updated) return;

    const existingBadges = new Set(updated.badges || []);
    const newBadges: string[] = [];
    for (const badge of Object.values(BADGES)) {
      if (updated.points >= badge.threshold && !existingBadges.has(badge.name)) {
        newBadges.push(badge.name);
      }
    }

    if (newBadges.length > 0) {
      return await User.findByIdAndUpdate(
        userId,
        { $addToSet: { badges: { $each: newBadges } } },
        { new: true }
      );
    }

    return updated;
  } catch (error) {
    console.error("Error awarding points:", error);
  }
}
