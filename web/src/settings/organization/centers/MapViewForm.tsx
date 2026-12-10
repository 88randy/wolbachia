import { useMutation, useQueryClient } from "@tanstack/react-query";
import { unwrap } from "@wolbachia/api-client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../../../components/kit/FormFooter";
import { FormLayout } from "../../../components/kit/FormLayout";
import { FormSection } from "../../../components/kit/FormSection";
import { useFormSheetClose } from "../../../components/kit/FormSheet";
import { TextField } from "../../../forms/TextField";
import { MapPointPicker } from "../../../map-picker/MapPointPicker";
import { Button } from "../../../ui/Button";
import { useToast } from "../../../ui/toast-context";
import { errorKeyOf } from "./centers-api";
import { useCentersScope } from "./use-centers-scope";

export interface MapViewDraft {
  /** `[longitude, latitude]`, placed on the map; never typed. */
  location: number[] | null;
  zoom: string;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 20;

function useSaveMapView(center: string | null, onDone: () => void) {
  const { t } = useTranslation();
  const scope = useCentersScope();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (draft: { location: number[]; zoom: number }) =>
      unwrap(
        await scope.client.POST("/api/v1/map-views/", {
          body: {
            center,
            longitude: draft.location[0] ?? 0,
            latitude: draft.location[1] ?? 0,
            zoom: draft.zoom,
          },
        }),
      ),
    onSuccess: () => {
      // `/me/` carries the resolved view every map opens at.
      void queryClient.invalidateQueries();
      showToast({ message: t("centersAdmin.mapView.saved"), tone: "success" });
      onDone();
    },
  });
}

function ZoomField(props: {
  value: string;
  error: string | undefined;
  onChange: (v: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <TextField
      id="map-view-zoom"
      label={t("centersAdmin.mapView.zoom")}
      hint={t("centersAdmin.mapView.zoomHint")}
      type="number"
      inputMode="numeric"
      min={MIN_ZOOM}
      max={MAX_ZOOM}
      step={1}
      required
      value={props.value}
      error={props.error}
      onChange={(event) => {
        props.onChange(event.currentTarget.value);
      }}
    />
  );
}

function MapViewFooter(props: { isPending: boolean; isValid: boolean; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <FormFooter>
      <Button variant="secondary" onClick={props.onCancel}>
        {t("common.actions.cancel")}
      </Button>
      <Button type="submit" loading={props.isPending} disabled={!props.isValid}>
        {t("centersAdmin.mapView.save")}
      </Button>
    </FormFooter>
  );
}

function MapViewFields(props: {
  draft: MapViewDraft;
  error: string | undefined;
  onChange: (draft: MapViewDraft) => void;
}) {
  const { t } = useTranslation();
  const { draft, onChange } = props;
  return (
    <FormSection title={t("centersAdmin.mapView.formTitle")}>
      <MapPointPicker
        value={draft.location}
        onChange={(location) => {
          onChange({ ...draft, location });
        }}
        label={t("centersAdmin.mapView.center")}
      />
      <ZoomField
        value={draft.zoom}
        error={props.error}
        onChange={(zoom) => {
          onChange({ ...draft, zoom });
        }}
      />
    </FormSection>
  );
}

/** Click the map for the center, then pick the zoom; saving appends a new map view. */
export function MapViewForm(props: {
  center: string | null;
  initial: MapViewDraft;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(props.initial);
  const close = useFormSheetClose(props.onClose);
  const save = useSaveMapView(props.center, props.onClose);
  const zoom = Number(draft.zoom);
  const { location } = draft;
  const isValid = location !== null && draft.zoom !== "" && zoom >= MIN_ZOOM && zoom <= MAX_ZOOM;
  return (
    <FormLayout
      label={t("centersAdmin.mapView.formTitle")}
      surface="plain"
      onSubmit={(event) => {
        event.preventDefault();
        if (location !== null && isValid) save.mutate({ location, zoom });
      }}
      footer={<MapViewFooter isPending={save.isPending} isValid={isValid} onCancel={close} />}
    >
      <MapViewFields
        draft={draft}
        error={save.error ? t(errorKeyOf(save.error)) : undefined}
        onChange={setDraft}
      />
    </FormLayout>
  );
}
