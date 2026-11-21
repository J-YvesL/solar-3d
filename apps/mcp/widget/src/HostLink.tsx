/** A link opened by the host instead of the sandboxed page (both widgets' footers). */
export function HostLink({
  url,
  label,
  openLink,
}: {
  url: string;
  label: string;
  openLink: (url: string) => void;
}) {
  return (
    <a
      href={url}
      onClick={(event) => {
        event.preventDefault();
        openLink(url);
      }}
    >
      {label}
    </a>
  );
}
