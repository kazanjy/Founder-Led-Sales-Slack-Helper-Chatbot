import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { listAllChannels } from "@/lib/slack/channels";

export async function GET(request: NextRequest) {
  const teamId = request.nextUrl.searchParams.get("team_id");

  if (!teamId) {
    return NextResponse.json({ error: "team_id required" }, { status: 400 });
  }

  const workspace = await prisma.workspace.findUnique({
    where: { slackTeamId: teamId },
  });

  if (!workspace) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  try {
    // Follows Slack's cursor; a single page stops at 200.
    const channels = await listAllChannels(workspace.botToken, "public_channel");

    return NextResponse.json({ channels });
  } catch (error) {
    console.error("Error listing channels:", error);
    return NextResponse.json(
      { error: "Failed to list channels" },
      { status: 500 }
    );
  }
}
