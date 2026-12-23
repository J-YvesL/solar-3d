import type { Locale } from "@solar/types";
import { t } from "@solar/body-card";
import "../../styles/screenCenter.css";
import "./errorScreen.css";

interface Props {
  message: string;
  onRetry: () => void;
  locale: Locale;
}

export function ErrorScreen({ message, onRetry, locale }: Props) {
  return (
    <div className="screen-center">
      <p>{t(locale, "errorTitle")}</p>
      <p className="error-detail">{message}</p>
      <button className="retry-btn" onClick={onRetry}>
        {t(locale, "retry")}
      </button>
    </div>
  );
}
