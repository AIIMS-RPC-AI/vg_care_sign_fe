/// <reference types="vite/client" />

declare global {
  interface Window {
    /** Backend base URL, injected by the care_fe host. */
    CARE_API_URL: string;
    /** The host's auth context object. React is shared, so useContext() works across the boundary. */
    AuthUserContext: React.Context<unknown>;
    /** The full careConfig object. */
    __CORE_ENV__: Record<string, unknown>;
    /** Per-plugin runtime metadata from plug_config, keyed by slug. Frozen. */
    __CARE_PLUGIN_RUNTIME__?: {
      meta: Record<string, Record<string, unknown>>;
    };
  }
}

export {};
