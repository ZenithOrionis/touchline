import Link from "next/link";
import { CheckCircle2, MapPin, MessageSquare, ShieldAlert, ShieldCheck, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ReportDialog } from "@/components/shared/ReportDialog";
import { FollowPlayerButton } from "@/components/player/FollowPlayerButton";
import { FollowConnectionsTrigger } from "@/components/shared/FollowConnectionsTrigger";
import { ZoomableImage } from "@/components/shared/ZoomableImage";
import { PostsSectionClient } from "@/components/shared/PostsSectionClient";
import type { SafePlayerProfileDTO } from "@/lib/safeguarding";
import type { FeedPostItem, ViewerAuthorIdentity } from "@/lib/feed-posts";
import { formatDateShort } from "@/lib/utils";

export interface ScoutingCardCareerItem {
  id: string;
  clubName: string;
  season: string;
  competitionLevel: string;
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
}

export interface ScoutingCardAchievementItem {
  id: string;
  title: string;
  date: Date;
  description: string;
  imageUrl: string | null;
  videoUrl: string | null;
  confirmedClubName: string | null;
}

export function ScoutingCardView({
  profile,
  career,
  achievements,
  completeness,
  isOwner,
  isAuthenticated,
  followerCount = 0,
  followingCount = 0,
  isFollowing = false,
  canDirectMessage = false,
  targetUserId = null,
  posts = [],
  canComment = false,
  viewerIdentity,
  viewerPlayerProfileId = null,
}: {
  profile: SafePlayerProfileDTO;
  career: ScoutingCardCareerItem[];
  achievements: ScoutingCardAchievementItem[];
  completeness: { percent: number; missing: string[] };
  isOwner: boolean;
  isAuthenticated: boolean;
  followerCount?: number;
  followingCount?: number;
  isFollowing?: boolean;
  canDirectMessage?: boolean;
  targetUserId?: string | null;
  posts?: FeedPostItem[];
  canComment?: boolean;
  viewerIdentity?: ViewerAuthorIdentity;
  viewerPlayerProfileId?: string | null;
}) {
  const isOpenToTrials = profile.availability === "OPEN_TO_TRIALS";

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl px-3.5 py-5 sm:px-6 sm:py-8 space-y-5 sm:space-y-6">
      {/* Scouting Card Hero */}
      <div className="overflow-hidden rounded-xl border border-pitch-700 bg-pitch-900 text-chalk shadow-md">
        <div className="pitch-grid p-4 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center min-w-0">
              <img
                src={profile.avatarUrl ?? ""}
                alt={`${profile.displayName} avatar`}
                className="h-20 w-20 shrink-0 rounded-xl border-2 border-volt/70 bg-pitch-800 object-cover object-top sm:h-24 sm:w-24"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="accent" className="text-xs font-extrabold">
                    {profile.primaryPosition}
                    {profile.secondaryPosition ? ` / ${profile.secondaryPosition}` : ""}
                  </Badge>
                  <Badge
                    variant={isOpenToTrials ? "success" : "secondary"}
                    className={
                      isOpenToTrials
                        ? "bg-emerald-400/20 text-emerald-100 border-emerald-300/30"
                        : "bg-pitch-800 text-chalk/80 border-pitch-700"
                    }
                  >
                    {isOpenToTrials ? "Open to Trials" : "Not Looking"}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="border-chalk/25 bg-pitch-950/50 text-chalk"
                  >
                    {profile.footballCategory === "WOMENS" ? "Women's Football" : "Men's Football"}
                  </Badge>
                </div>

                <h1 className="mt-2 font-display text-2xl font-extrabold uppercase tracking-tight break-words sm:text-4xl">
                  {profile.displayName}
                </h1>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-chalk/80">
                  <span className="inline-flex items-center gap-1 break-words">
                    <MapPin className="h-4 w-4 shrink-0 text-volt" />
                    {profile.region}
                  </span>
                  <span>Age Group: {profile.ageGroup}</span>
                  <span>Foot: {profile.preferredFoot}</span>
                  {!profile.isMinor && profile.nationality && (
                    <span>Nationality: {profile.nationality}</span>
                  )}
                  {!profile.isMinor && profile.heightCm && (
                    <span>Height: {profile.heightCm} cm</span>
                  )}
                  {!profile.isMinor && profile.weightKg && (
                    <span>Weight: {profile.weightKg} kg</span>
                  )}
                </div>
                <FollowConnectionsTrigger
                  endpoint={`/api/players/${profile.id}/connections`}
                  ownerName={profile.displayName}
                  followerCount={followerCount}
                  followingCount={followingCount}
                  isAuthenticated={isAuthenticated}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isOwner && (
                <FollowPlayerButton
                  playerProfileId={profile.id}
                  initialFollowing={isFollowing}
                  initialCount={followerCount}
                  isAuthenticated={isAuthenticated}
                />
              )}
              {canDirectMessage && targetUserId && (
                <Button asChild variant="accent" size="sm">
                  <Link href={`/messages?friend=${targetUserId}`}>
                    <MessageSquare className="h-4 w-4" />
                    Message
                  </Link>
                </Button>
              )}
              {isOwner && (
                <Button asChild variant="accent" size="sm">
                  <Link href="/profile/edit">Edit Scouting Card</Link>
                </Button>
              )}
              <div className="rounded-md bg-white/95">
                <ReportDialog
                  targetType="PLAYER"
                  targetId={profile.id}
                  targetLabel={profile.displayName}
                  isAuthenticated={isAuthenticated}
                />
              </div>
            </div>
          </div>

          {profile.bio && (
            <p className="mt-5 max-w-3xl text-sm leading-relaxed text-chalk/85">
              {profile.bio}
            </p>
          )}

          {/* Safeguarding notice for minor profiles */}
          {profile.isMinor && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-volt/30 bg-pitch-950/70 px-4 py-3 text-xs text-chalk/90">
              <div className="flex items-center gap-2">
                {profile.consentStatus === "APPROVED" ? (
                  <ShieldCheck className="h-4 w-4 text-volt shrink-0" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-300 shrink-0" />
                )}
                <span>
                  <strong>Under-18 Safeguarding Active:</strong> Date of birth, contact details,
                  nationality, height, and weight are hidden. Visible to verified clubs only once
                  guardian consent is approved ({profile.consentStatus}).
                </span>
              </div>
              {profile.inviteCode && (
                <span className="rounded bg-pitch-800 px-2.5 py-1 font-mono text-volt">
                  Guardian Invite Code: {profile.inviteCode}
                </span>
              )}
            </div>
          )}

          {/* Profile completeness */}
          {isOwner && (
            <div className="mt-5 rounded-lg border border-pitch-700 bg-pitch-950/50 p-4">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Profile Completeness</span>
                <span className="text-volt">{completeness.percent}%</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-pitch-800">
                <div
                  className="h-full bg-volt transition-all"
                  style={{ width: `${completeness.percent}%` }}
                />
              </div>
              {completeness.missing.length > 0 && (
                <p className="mt-2 text-xs text-chalk/70">
                  Add to reach 100%: {completeness.missing.join(", ")}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Football CV: Playing History */}
      <Card>
        <CardHeader className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <CardTitle className="text-xl uppercase text-pitch-900 sm:text-2xl">
            Playing History
          </CardTitle>
          {isOwner && (
            <Button asChild variant="outline" size="sm" className="self-start sm:self-auto">
              <Link href="/profile/edit#career">Manage History</Link>
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
          {career.length === 0 ? (
            <p className="text-sm text-muted-foreground">No playing history added yet.</p>
          ) : (
            <>
              {/* Mobile card layout so all stats stay readable without clipping */}
              <div className="space-y-3 md:hidden">
                {career.map((row) => (
                  <div key={row.id} className="rounded-lg border p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-pitch-900 break-words">
                          {row.clubName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {row.competitionLevel}
                        </p>
                      </div>
                      <Badge variant="outline">{row.season}</Badge>
                    </div>
                    <div className="grid grid-cols-4 gap-2 rounded-md bg-pitch-50/70 px-2.5 py-2 text-center">
                      <div>
                        <p className="text-[10px] uppercase text-muted-foreground">Apps</p>
                        <p className="text-sm font-bold text-pitch-900">{row.appearances}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-muted-foreground">Goals</p>
                        <p className="text-sm font-bold text-pitch-900">{row.goals}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-muted-foreground">Assists</p>
                        <p className="text-sm font-bold text-pitch-900">{row.assists}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-muted-foreground">CS</p>
                        <p className="text-sm font-bold text-pitch-900">{row.cleanSheets}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table layout */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="py-2 pr-4">Club</th>
                      <th className="py-2 pr-4">Season</th>
                      <th className="py-2 pr-4">Level</th>
                      <th className="py-2 pr-3 text-right">Apps</th>
                      <th className="py-2 pr-3 text-right">Goals</th>
                      <th className="py-2 pr-3 text-right">Assists</th>
                      <th className="py-2 text-right">Clean Sheets</th>
                    </tr>
                  </thead>
                  <tbody>
                    {career.map((row) => (
                      <tr key={row.id} className="border-b last:border-b-0">
                        <td className="py-3 pr-4 font-semibold text-pitch-900">{row.clubName}</td>
                        <td className="py-3 pr-4">{row.season}</td>
                        <td className="py-3 pr-4 text-muted-foreground">{row.competitionLevel}</td>
                        <td className="py-3 pr-3 text-right font-medium">{row.appearances}</td>
                        <td className="py-3 pr-3 text-right font-medium">{row.goals}</td>
                        <td className="py-3 pr-3 text-right font-medium">{row.assists}</td>
                        <td className="py-3 text-right font-medium">{row.cleanSheets}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Achievements */}
      <Card>
        <CardHeader className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <CardTitle className="text-xl uppercase text-pitch-900 sm:text-2xl">
            Achievements & Highlights
          </CardTitle>
          {isOwner && (
            <Button asChild variant="outline" size="sm" className="self-start sm:self-auto">
              <Link href="/profile/edit#achievements">Add Achievement</Link>
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
          {achievements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No achievements posted yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2">
              {achievements.map((item) => (
                <div key={item.id} className="min-w-0 rounded-lg border p-3.5 sm:p-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-bold text-pitch-900 break-words">
                      {item.title}
                    </h3>
                    {item.confirmedClubName ? (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" />
                        Confirmed by {item.confirmedClubName}
                      </Badge>
                    ) : (
                      <Badge variant="outline">Self-reported</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDateShort(item.date)}
                  </p>
                  <p className="text-sm text-foreground break-words">{item.description}</p>
                  {item.imageUrl && (
                    <ZoomableImage
                      src={item.imageUrl}
                      alt={item.title}
                      buttonClassName="mt-2"
                      className="block h-auto w-auto max-h-96 max-w-full rounded-md border"
                    />
                  )}
                  {item.videoUrl && (
                    <a
                      href={item.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-pitch-800 underline"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Watch highlight clip
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Player Posts (Public Adult Accounts) */}
      {!profile.isMinor && viewerIdentity && (
        <PostsSectionClient
          title="Posts"
          initialPosts={posts}
          emptyMessage={
            isOwner
              ? "You have not published any posts yet."
              : "No posts published yet."
          }
          isAuthenticated={isAuthenticated}
          canComment={canComment}
          viewerIdentity={viewerIdentity}
          viewerPlayerProfileId={viewerPlayerProfileId}
          headerAction={
            isOwner ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/feed">Share Post on Feed</Link>
              </Button>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
