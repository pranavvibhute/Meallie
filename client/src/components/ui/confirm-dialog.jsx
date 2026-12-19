import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './button';

function ConfirmDialog({ title, description, confirmLabel, onConfirm, onDismiss }) {
  const ref = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  function close(confirmed) {
    ref.current?.close();
    onDismiss();
    if (confirmed) onConfirm();
  }

  return createPortal(
    <dialog ref={ref} className="confirm-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
      onCancel={event => { event.preventDefault(); close(false); }}>
      <h2 id={titleId}>{title}</h2>
      <p id={descriptionId}>{description}</p>
      <div className="actions dialog-actions">
        <Button variant="outline" autoFocus onClick={() => close(false)}>Cancel</Button>
        <Button onClick={() => close(true)}>{confirmLabel}</Button>
      </div>
    </dialog>,
    document.body,
  );
}

export function useConfirmation() {
  const [request, setRequest] = useState(null);
  return {
    ask: setRequest,
    dialog: request && <ConfirmDialog {...request} onDismiss={() => setRequest(null)} />,
  };
}
