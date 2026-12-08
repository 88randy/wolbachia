import appConfig from "../../app.json";

/**
 * The one version of this build: `expo.version` in app.json is what the APK is built with, so
 * login, Settings, the update check and the server all read it from here (package.json's version
 * is only a workspace placeholder and must not be shown).
 */
export const APP_VERSION: string = appConfig.expo.version;
