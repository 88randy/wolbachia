import { CameraView } from "expo-camera";
import { QrCode, X } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { openSystemSetting } from "../../system-settings/open-system-setting.ts";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import type { MotorcycleOption } from "./domain.ts";
import { useMotorcycleScan } from "./use-motorcycle-scan.ts";

const styles = StyleSheet.create({ fill: { flex: 1 } });
const BARCODE_SETTINGS = { barcodeTypes: ["qr" as const] };

interface Props {
  readonly options: readonly MotorcycleOption[];
  readonly onFound: (option: MotorcycleOption) => void;
}

type Scan = ReturnType<typeof useMotorcycleScan>;

function ScanCamera({ scan }: { scan: Scan }) {
  const t = useT();
  return (
    <>
      <View className="h-64 overflow-hidden rounded-card bg-navy">
        <CameraView
          style={styles.fill}
          facing="back"
          accessibilityLabel={t("field.open.scanHint")}
          barcodeScannerSettings={BARCODE_SETTINGS}
          onMountError={scan.stop}
          onBarcodeScanned={(result) => {
            if (result.type === "qr") scan.read(result.data);
          }}
        />
      </View>
      <SecondaryButton icon={X} label={t("field.action.cancel")} onPress={scan.stop} />
    </>
  );
}

function CameraProblem({ scan }: { scan: Scan }) {
  const t = useT();
  if (scan.problem === "unknown")
    return <InfoNotice tone="warning" message={t("field.open.scanUnknown")} />;
  if (scan.problem !== "denied" && scan.problem !== "blocked") return null;
  const isDenied = scan.problem === "denied";
  return (
    <InfoNotice
      tone="warning"
      message={t(isDenied ? "field.scan.cameraAsk" : "field.scan.cameraDenied")}
      action={{
        label: t(isDenied ? "field.scan.allowCamera" : "field.scan.openSettings"),
        onPress: () => {
          if (isDenied) void scan.start();
          else void openSystemSetting("app");
        },
      }}
    />
  );
}

/** "Escanear QR de la moto": one button that opens the camera and picks the motorcycle by itself. */
export function MotorcycleScanner({ options, onFound }: Props) {
  const t = useT();
  const scan = useMotorcycleScan(options, onFound);
  return (
    <View className="gap-3">
      {scan.isScanning ? (
        <ScanCamera scan={scan} />
      ) : (
        <SecondaryButton
          icon={QrCode}
          label={t("field.open.scanMotorcycle")}
          onPress={() => {
            void scan.start();
          }}
        />
      )}
      <CameraProblem scan={scan} />
    </View>
  );
}
