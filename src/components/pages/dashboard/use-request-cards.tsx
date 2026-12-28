import { useState } from 'react';
import { RequestCard, type Viewer } from '@/components/pages/requests/request-card';
import { RequestDialogs, type RequestDialog } from '@/components/pages/requests/request-dialogs';
import { useRequestAction } from '@/components/pages/requests/use-requests';
import type { ServiceRequest } from '@/contracts';
import { useAuthStore, useMembership } from '@/stores/auth.store';

export function useRequestCards(now: number) {
  const me = useAuthStore((state) => state.me);
  const membership = useMembership();
  const action = useRequestAction();
  const [dialog, setDialog] = useState<RequestDialog>(null);
  const viewer: Viewer = { id: me?.id ?? '', can: (permission) => membership?.permissions.includes(permission) ?? false };

  const card = (request: ServiceRequest, inTableWindow = false) => (
    <RequestCard
      request={request}
      now={now}
      viewer={viewer}
      busy={action.isPending && action.variables?.id === request.id}
      onAction={(name) => action.mutate({ id: request.id, action: name })}
      onDialog={setDialog}
      inTableWindow={inTableWindow}
    />
  );
  return { viewer, card, dialogs: <RequestDialogs dialog={dialog} onClose={() => setDialog(null)} /> };
}
