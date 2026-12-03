import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { CHANNEL_NAME } from "@/utils/stepUp";

/**
 * Where the IdP sends the sign popup. Hands the query string (code and state) to the page
 * that opened the popup over a same-origin channel, then closes. Nothing is stored.
 */
export default function StepUpCallback() {
  const { t } = useTranslation();
  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage({ type: CHANNEL_NAME, search: window.location.search });
    channel.close();
    window.close();
  }, []);
  return (
    // Covers the app shell the host draws around plugin routes while the pop-up closes.
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-white p-6">
      <p role="status" className="text-sm text-gray-600">
        {t("sign__completing")}
      </p>
    </div>
  );
}
