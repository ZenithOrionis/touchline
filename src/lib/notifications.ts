import { prisma } from "./db";

export interface NotificationInput {
  userId: string;
  type: string;
  title: string;
  body: string;
  linkUrl: string;
}

export async function createNotification(input: NotificationInput): Promise<void> {
  await prisma.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      linkUrl: input.linkUrl,
    },
  });
}

export async function createNotificationsBulk(
  inputs: NotificationInput[]
): Promise<void> {
  if (inputs.length === 0) return;
  await prisma.notification.createMany({
    data: inputs.map((input) => ({
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      linkUrl: input.linkUrl,
    })),
  });
}
