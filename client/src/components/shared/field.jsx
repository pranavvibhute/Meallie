import { cloneElement, useId } from 'react';

export function Field({ label: title, children, error }) {
  const id = useId();
  const controlId = children.props.id || id;
  const errorId = controlId + '-error';
  return <div className="field">
    <label className="field-label" htmlFor={controlId}>{title}</label>
    {cloneElement(children, {
      id: controlId,
      ...(error ? { 'aria-invalid': true, 'aria-describedby': [children.props['aria-describedby'], errorId].filter(Boolean).join(' ') } : {}),
    })}
    {error && <small className="field-error" id={errorId} role="alert">{error}</small>}
  </div>;
}
