// Browser-only ports: no app services, native permissions, navigation or writes.
export const useOrganizationTimeZone = () => "America/Merida";
export const androidNavigation = { launch: () => Promise.resolve() };
