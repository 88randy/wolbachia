import { View } from "react-native";

import type { AuthSnapshot } from "../../auth/auth-controller.ts";
import { useLoginForm } from "../../auth/use-login-form.ts";
import { useStyles } from "../../theme/ThemeProvider.tsx";
import { ForgotPasswordSheet } from "./ForgotPasswordSheet.tsx";
import { LoginActions } from "./LoginActions.tsx";
import { LoginConnectionPanel } from "./LoginConnectionPanel.tsx";
import { LoginContent } from "./LoginContent.tsx";
import { createAuthStyles } from "./auth-styles.ts";

export function LoginScreen({ snapshot }: { readonly snapshot: AuthSnapshot }) {
  const styles = useStyles(createAuthStyles);
  const form = useLoginForm();
  if (form.canConfigureServer && form.isServerOpen)
    return <LoginConnectionPanel close={form.toggleServer} />;
  return (
    <View style={styles.root}>
      <LoginContent snapshot={snapshot} form={form} />
      <LoginActions form={form} isOnline={snapshot.isOnline} />
      <ForgotPasswordSheet isOpen={form.isForgotOpen} close={form.closeForgot} />
    </View>
  );
}
