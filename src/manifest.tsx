import { lazy } from "react";

import Page from "./components/Page";

// Keep heavy imports out of this module: it loads on every care_fe page load.
const FileActions = lazy(() => import("./components/FileActions"));
const QuestionnaireResponseActions = lazy(
  () => import("./components/QuestionnaireResponseActions"),
);
const PendingCosign = lazy(() => import("./pages/PendingCosign"));
const StepUpCallback = lazy(() => import("./pages/StepUpCallback"));

/**
 * Structural mirror of the host's manifest fields this plugin uses.
 * Plugins are separate builds, so `care_fe` types cannot be imported.
 * Verify against `care_fe/src/pluginTypes.ts`
 * (`routes`, `navItems`, `components`).
 */
interface Manifest {
  plugin: string;
  routes: Record<string, (params: Record<string, string>) => React.ReactNode>;
  navItems: { id: string; name: string; url: string }[];
  extends: string[];
  components: Record<string, React.LazyExoticComponent<never>>;
}

const manifest: Manifest = {
  plugin: "vg_care_sign_fe",
  routes: {
    // The IdP redirects the sign pop-up here. A normal signed-in route: the pop-up shares
    // the user's session, and public routes bounce signed-in users to "/".
    "/sign/callback": () => (
      <Page>
        <StepUpCallback />
      </Page>
    ),
    "/facility/:facilityId/pending-cosign": ({ facilityId }) => (
      <Page>
        <PendingCosign facilityId={facilityId} />
      </Page>
    ),
  },
  // The host renders a nav name as given, without translating it.
  navItems: [
    {
      id: "vg_care_sign_fe.pending_cosign",
      name: "Pending co-signature",
      url: "pending-cosign",
    },
  ],
  extends: [],
  components: {
    FileActions: FileActions as never,
    QuestionnaireResponseActions: QuestionnaireResponseActions as never,
  },
};

export default manifest;
