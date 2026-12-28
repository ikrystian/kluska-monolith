import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { Conversation } from '@/models';
import { readMessageRequest } from '@/lib/chat-request';
import { chatErrorResponse } from '@/lib/chat-response';
import { jsonWithEtag } from '@/lib/http-cache';
import {
  conversationView,
  findOrCreateConversation,
  listConversationViews,
  requireChatUser,
  sendMessage,
} from '@/lib/chat';

// GET - The caller's conversations, each with `contact` = the other participant.
export async function GET(request: NextRequest) {
  try {
    const user = requireChatUser(await getRequestUser(request));
    await connectToDatabase();
    // Polled while the app is open: unchanged lists go back as an empty 304.
    return jsonWithEtag(request, { data: await listConversationViews(user.id) });
  } catch (error) {
    return chatErrorResponse(error, 'GET /api/conversations');
  }
}

// POST - Open (or create) the conversation with { userId }, optionally sending { text } and files in it.
export async function POST(request: NextRequest) {
  try {
    const user = requireChatUser(await getRequestUser(request));
    const { userId, text, attachments } = await readMessageRequest(request, user);
    await connectToDatabase();

    const conversation = await findOrCreateConversation(user, userId);
    if (text.trim() || attachments.length > 0) {
      await sendMessage(conversation, user, text, attachments);
    }

    const fresh = await Conversation.findById(conversation._id);
    return NextResponse.json({ data: await conversationView(fresh ?? conversation, user.id) }, { status: 201 });
  } catch (error) {
    return chatErrorResponse(error, 'POST /api/conversations');
  }
}
