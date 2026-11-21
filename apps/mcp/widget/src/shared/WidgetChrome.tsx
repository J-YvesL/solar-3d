import type { Locale } from "@solar/contracts";
import { TEXTURES_CREDIT, t } from "@solar/body-card";
import { HostLink } from "./HostLink";

/** The loading line before the first result, or the error of a failed call. */
export function StatusLine({ message, error }: { message: string; error: boolean }) {
  return (
    <div
      className={error ? "widget-status widget-status-error" : "widget-status"}
      role={error ? "alert" : undefined}
    >
      {message}
    </div>
  );
}

/** Both widgets' footer: the page of what is shown on the site, and the texture credit. */
export function WidgetFooter({
  siteUrl,
  locale,
  openLink,
}: {
  siteUrl: string;
  locale: Locale;
  openLink: (url: string) => void;
}) {
  return (
    <footer className="widget-footer">
      <HostLink url={siteUrl} label={`${t(locale, "openInSite")} ↗`} openLink={openLink} />
      <HostLink url={TEXTURES_CREDIT.url} label={TEXTURES_CREDIT.label} openLink={openLink} />
    </footer>
  );
}
