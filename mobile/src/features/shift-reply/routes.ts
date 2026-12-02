/** Routes of the observation reply (#444) and the read-only notice detail, by feature convention. */
declare module "../../navigation/feature-routes.ts" {
  interface FeatureRouteParams {
    shiftReply: { readonly shiftId: string; readonly decisionId: string };
    noticeDetail: { readonly noticeId: string };
  }
}

export {};
