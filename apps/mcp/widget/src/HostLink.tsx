/** Same credit as the site footer (doc 08): the textures are CC BY 4.0. */
export const TEXTURES_CREDIT_URL = "https://www.solarsystemscope.com/textures/";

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
