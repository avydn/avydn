import { MediaFacade } from '../../media/application/media.facade';
import type { ConversationRecord } from '../infrastructure/persistence/conversation.repository';

export async function hydrateConversationMedia(
  media: MediaFacade,
  conversation: ConversationRecord,
): Promise<ConversationRecord> {
  const messages = await Promise.all(
    conversation.messages.map(async (message) => ({
      ...message,
      attachments: await Promise.all(
        (message.attachments ?? []).map(async (attachment) => ({
          ...attachment,
          signedUrl: await media.getSignedGetUrl(attachment.objectKey),
        })),
      ),
    })),
  );
  return { ...conversation, messages };
}
