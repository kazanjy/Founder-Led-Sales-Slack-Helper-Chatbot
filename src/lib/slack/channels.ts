import { prisma } from "@/lib/db";
import { getSlackClient } from "./client";

/**
 * Backfill a ChannelClaim row with its Slack-side metadata (display name
 * and most-recent-message timestamp). Safe to fire-and-forget — all
 * failure modes (missing workspace, missing scope, private channels the
 * bot isn't in, etc.) are caught and logged.
 *
 * Only issues a Slack call when at least one of the cached fields is
 * null, so re-calling this on an already-populated claim is a cheap
 * DB read.
 */
export async function syncChannelClaim(claimId: string): Promise<void> {
  try {
    const claim = await prisma.channelClaim.findUnique({
      where: { id: claimId },
      select: {
        id: true,
        slackChannelId: true,
        slackChannelName: true,
        lastMessageAt: true,
        workspace: { select: { botToken: true } },
      },
    });
    if (!claim) return;
    if (claim.slackChannelName && claim.lastMessageAt) return;

    const client = getSlackClient(claim.workspace.botToken);
    const info = await client.conversations.info({ channel: claim.slackChannelId });
    const channel = info.channel as
      | { name?: string; latest?: { ts?: string } }
      | undefined;
    if (!channel) return;

    const updates: { slackChannelName?: string; lastMessageAt?: Date } = {};
    if (!claim.slackChannelName && channel.name) {
      updates.slackChannelName = `#${channel.name}`;
    }
    // conversations.info includes `latest` when the bot is a channel
    // member. Going forward, the message-event handler keeps this
    // fresh; this just seeds the field for channels that were claimed
    // before the event handler was in place.
    if (!claim.lastMessageAt && channel.latest?.ts) {
      const seconds = parseFloat(channel.latest.ts);
      if (Number.isFinite(seconds)) {
        updates.lastMessageAt = new Date(seconds * 1000);
      }
    }

    if (Object.keys(updates).length === 0) return;
    await prisma.channelClaim.update({ where: { id: claimId }, data: updates });
  } catch (err) {
    console.error(`syncChannelClaim ${claimId} failed:`, err);
  }
}

/**
 * Every channel in a workspace, following Slack's cursor to the end.
 *
 * conversations.list is paginated. The three places that listed
 * channels each made ONE call with limit 200 and ignored
 * response_metadata.next_cursor — so in any workspace with more than
 * 200 channels, the rest simply weren't there. Not an error, not a
 * truncation notice: a picker that quietly didn't contain the channel
 * someone was looking for.
 *
 * 200 per page is Slack's own recommendation for this endpoint; larger
 * pages are accepted but time out more often, so the fix is more
 * requests rather than bigger ones.
 *
 * MAX_PAGES is a stop, not a limit anyone should hit: conversations.list
 * is rate-limited around 20 requests a minute, so an unbounded loop on
 * a pathological workspace would hang the request rather than fail.
 * Hitting it logs loudly, because at that point the picker is lying
 * again and somebody should know.
 */
const CHANNELS_PER_PAGE = 200;
const MAX_PAGES = 25; // 5,000 channels

export interface SlackChannelSummary {
  id: string;
  name: string;
  is_member?: boolean;
}

export async function listAllChannels(
  botToken: string,
  types = "public_channel"
): Promise<SlackChannelSummary[]> {
  const client = getSlackClient(botToken);
  const out: SlackChannelSummary[] = [];
  let cursor: string | undefined;
  let pages = 0;

  do {
    const result = await client.conversations.list({
      types,
      exclude_archived: true,
      limit: CHANNELS_PER_PAGE,
      ...(cursor ? { cursor } : {}),
    });

    for (const ch of result.channels || []) {
      if (ch.id && ch.name) {
        out.push({ id: ch.id, name: ch.name, is_member: ch.is_member });
      }
    }

    // Slack sends an empty string rather than omitting the field when
    // there is no next page, so a plain truthiness check is required.
    cursor = result.response_metadata?.next_cursor || undefined;
    pages++;

    if (cursor && pages >= MAX_PAGES) {
      console.warn(
        `[slack/channels] stopped after ${MAX_PAGES} pages (${out.length} channels) ` +
          `with more remaining — the channel list is incomplete.`
      );
      break;
    }
  } while (cursor);

  return out.sort((a, b) => a.name.localeCompare(b.name));
}
