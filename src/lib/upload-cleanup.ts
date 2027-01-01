import { prisma } from "./db";

/** Deletes an UploadedFile row only if no remaining Post, Profile, Achievement, Club, or DM references it. */
export async function cleanupOrphanedUpload(imageUrl: string | null | undefined): Promise<void> {
  if (!imageUrl || !imageUrl.startsWith("/api/uploads/")) return;
  const filename = imageUrl.replace("/api/uploads/", "");
  const [posts, profiles, achievements, clubs, dms] = await Promise.all([
    prisma.post.count({ where: { imageUrl } }),
    prisma.playerProfile.count({ where: { avatarUrl: imageUrl } }),
    prisma.achievement.count({ where: { imageUrl } }),
    prisma.club.count({ where: { crestUrl: imageUrl } }),
    prisma.directMessage.count({ where: { imageUrl, deletedAt: null } }),
  ]);
  if (posts + profiles + achievements + clubs + dms === 0) {
    await prisma.uploadedFile.deleteMany({ where: { filename } });
  }
}
