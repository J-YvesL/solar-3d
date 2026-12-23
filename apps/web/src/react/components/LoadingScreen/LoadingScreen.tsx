import type { Locale } from "@solar/types";
import { t } from "@solar/body-card";
import "../../styles/screenCenter.css";
import "./loadingScreen.css";

interface Props {
  locale: Locale;
}

export function LoadingScreen({ locale }: Props) {
  return (
    <div className="screen-center">
      <p className="loading-text">{t(locale, "loading")}</p>
    </div>
  );
}
