import { CarePageHero } from '@/components/portal/shared/CarePageHero';
import { MessageCircle, UserRound } from 'lucide-react';
import { EmptyState } from '@/components/portal/shared/EmptyState';
import { MessageThread } from '@/components/portal/shared/MessageThread';
import { useAuth } from '@/hooks/useAuth';
import { useDietitians } from '@/hooks/useClients';

export function ClientMessagesScreen() {
  const { user } = useAuth();
  const { data: dietitians } = useDietitians();
  const dietitian = (dietitians ?? []).find((item) => item._id === user.assignedDietitian);

  return (
    <div className="portal-page client-messages-page">
      <CarePageHero eyebrow="YOUR CARE CONVERSATION" title="A little support goes a long way." description="Messages: ask a question, share an update or talk through your plan." icon={MessageCircle} />

      {!user.assignedDietitian ? (
        <EmptyState
          icon={UserRound}
          title="No dietitian assigned yet"
          description="Contact support to get assigned a dietitian so you can start messaging."
        />
      ) : (
        <div className="client-conversation-layout"><div className="client-conversation rounded-card border border-line bg-white shadow-soft">
          <MessageThread title={dietitian?.name ?? 'Your dietitian'} peerId={user.assignedDietitian} />
        </div><aside className="conversation-guide"><MessageCircle size={24} aria-hidden="true" /><h2>Stay connected.</h2><p>Questions about meals, activities or a recent check-in? Share them here with your dietitian.</p><div><strong>A helpful message includes</strong><ul><li>What you'd like help with</li><li>Any changes you've noticed</li><li>Questions about your next steps</li></ul></div><p className="text-xs">Messages are for routine care. For urgent medical help, contact local emergency services.</p></aside></div>
      )}
    </div>
  );
}
