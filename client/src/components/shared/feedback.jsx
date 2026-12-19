import { AlertCircle, CheckCircle2, Inbox, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function Feedback({ children, variant = 'error', retry }) {
  const Icon = variant === 'success' ? CheckCircle2 : AlertCircle;
  return <div className={'notice notice-feedback ' + variant} role={variant === 'error' ? 'alert' : 'status'}>
    <Icon aria-hidden="true" className="size-4" />
    <div>{children}</div>
    {retry && <Button variant="outline" onClick={retry}>Retry</Button>}
  </div>;
}
export function Pending({ query, children }) {
  if (query.isPending) return <div role="status" className="loading-state"><LoaderCircle aria-hidden="true" className="size-4 animate-spin" />Loading…</div>;
  if (query.isError) return <Feedback retry={() => query.refetch()}>{query.error.message}</Feedback>;
  return children(query.data);
}
export function ActionError({ mutation }) {
  return mutation.isError ? <Feedback>{mutation.error.message}</Feedback> : null;
}
export function Empty({ children = 'Nothing here yet.' }) { return <div className="empty"><Inbox aria-hidden="true" className="size-5 text-muted-foreground" /><p>{children}</p></div>; }
