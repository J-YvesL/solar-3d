import { useEffect, useState } from "react";
import type { Locale } from "@solar/types";
import { t } from "#src/i18n/strings";
import { FactRow } from "./FactRow";

/** Live clock row in the visitor's own time zone — shown for Earth only. */
export function LocalTimeRow({ locale }: { locale: Locale }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const time = now.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return <FactRow label={t(locale, "localTime")} value={`${time} (${zone})`} />;
}
