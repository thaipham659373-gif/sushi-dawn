import type { Metadata } from 'next';
import { ChatScreen } from '@/views/guest/chat/ChatScreen';

export const metadata: Metadata = { title: 'Chat với quầy' };

export default function ChatPage() {
  return <ChatScreen />;
}
