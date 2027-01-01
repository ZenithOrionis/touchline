import Link from "next/link";
import { CheckCircle2, Clock, MapPin, ShieldAlert, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function ClubsDirectoryPage() {
  const clubs = await prisma.club.findMany({
    include: {
      _count: {
        select: {
          followers: true,
          trials: { where: { status: "OPEN" } },
          squads: true,
        },
      },
    },
    orderBy: [{ verificationStatus: "desc" }, { name: "asc" }],
    take: 100,
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-pitch-700">
          Organisations
        </p>
        <h1 className="font-display text-3xl font-bold uppercase text-pitch-900">
          Football Clubs on Touchline
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Browse verified and pending clubs across regional, academy, and non-league pathways.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {clubs.map((club) => (
          <Card key={club.id} className="hover:border-pitch-800/40 transition-colors">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  {club.crestUrl && (
                    <img
                      src={club.crestUrl}
                      alt={`${club.name} crest`}
                      className="h-14 w-14 rounded-lg border"
                    />
                  )}
                  <div>
                    <CardTitle className="text-2xl">
                      <Link href={`/clubs/${club.slug}`} className="hover:underline">
                        {club.name}
                      </Link>
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      {club.league} · {club.competitionLevel}
                    </p>
                  </div>
                </div>

                {club.verificationStatus === "VERIFIED" ? (
                  <Badge variant="success">
                    <CheckCircle2 className="h-3 w-3" />
                    Verified
                  </Badge>
                ) : club.verificationStatus === "PENDING" ? (
                  <Badge variant="warning">
                    <Clock className="h-3 w-3" />
                    Pending
                  </Badge>
                ) : (
                  <Badge variant="outline">
                    <ShieldAlert className="h-3 w-3" />
                    Unverified
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="line-clamp-2 text-muted-foreground">{club.description}</p>
              <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-pitch-900">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-pitch-700" />
                  {club.location} ({club.region})
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-pitch-700" />
                  {club._count.followers} followers · {club._count.trials} open trials
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
