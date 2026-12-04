import type { Metadata } from 'next';
import { ChatScreen } from './ChatScreen';

export const metadata: Metadata = { title: 'Chat với quầy' };

export default function ChatPage() {
  return <ChatScreen />;
}
