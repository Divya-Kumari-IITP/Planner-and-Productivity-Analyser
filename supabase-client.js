(function () {
  "use strict";

  const READY_EVENT = "focusspace:supabase-ready";

  function announceReady() {
    window.dispatchEvent(new CustomEvent(READY_EVENT));
  }

  function isConfigured(config) {
    return Boolean(
      typeof config.SUPABASE_URL === "string" &&
      config.SUPABASE_URL.startsWith("https://") &&
      typeof config.SUPABASE_PUBLISHABLE_KEY === "string" &&
      config.SUPABASE_PUBLISHABLE_KEY.length > 20 &&
      !config.SUPABASE_PUBLISHABLE_KEY.includes("PASTE_YOUR_")
    );
  }

  function createClientIfPossible() {
    if (window.supabaseClient && window.supabaseClient.auth) {
      window.supabaseReady = true;
      announceReady();
      return;
    }

    const config = window.APP_CONFIG || {};
    if (!isConfigured(config)) {
      window.supabaseReady = false;
      announceReady();
      return;
    }

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      window.supabaseReady = false;
      console.warn("Supabase library is unavailable. The timer will continue in local preview mode.");
      announceReady();
      return;
    }

    window.supabaseClient = window.supabase.createClient(
      config.SUPABASE_URL,
      config.SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true
        }
      }
    );
    window.supabaseReady = true;
    announceReady();
  }

  if (window.supabaseClient && window.supabaseClient.auth) {
    window.supabaseReady = true;
    announceReady();
    return;
  }

  const config = window.APP_CONFIG || {};
  if (!isConfigured(config)) {
    window.supabaseReady = false;
    announceReady();
    return;
  }

  // Load Supabase asynchronously. The visible timer does not wait for this CDN.
  const sdkScript = document.createElement("script");
  sdkScript.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
  sdkScript.async = true;
  sdkScript.onload = createClientIfPossible;
  sdkScript.onerror = function () {
    window.supabaseReady = false;
    console.warn("Could not load the Supabase library. The timer remains available in local preview mode.");
    announceReady();
  };
  document.head.appendChild(sdkScript);
})();
