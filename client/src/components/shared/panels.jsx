export function PageTitle({ title, description }) {
  return <header className="page-title"><h1>{title}</h1>{description && <p>{description}</p>}</header>;
}
export function Card({ title, children, className = '' }) {
  return <section className={'panel ' + className}>{title && <h2>{title}</h2>}{children}</section>;
}
