# Flow inventory (read-only snapshot)

Snapshot of branch `docs/flows-map` = `origin/master` 4c6456d0 (2026-12-07). Built from code, not from docs: the backend URL resolver (Django `get_resolver()` with `config.settings.dev`, no DB access; `shapely` stubbed), `packages/api-client/openapi.yaml` (430 operations, 361 paths, identical to the resolver output), web `routes.tsx` files, mobile `navigation/`, and a static grep of api-client call sites.

Method notes and limits:
- Permission cells come from `required_permissions` / `required_any_permissions` or from per-action alternatives (`supply_actions`, `permission_options`, `recount_actions`, `LABEL_PERMISSIONS`). Views with a custom `get_permissions()` are marked. Service-level `require_scope` checks that are not in the view map are not listed.
- Caller tags: `W` web, `M` mobile, `-` none found. A caller is a string literal `"/api/v1/..."` in non-test `web/src` or `mobile/src` (calls are `client.GET/POST("<literal path>")` of `@wolbachia/api-client`). Paths built dynamically are not seen; spot checks in section 5.
- Screen codes W1..W72 come from `docs/web-screens.md`; mobile P1..P33 from `design/mobile/README.md` plus `P<n>` comments in `mobile/src`.

## 1. Backend (`backend/`)

All routes live under `/api/v1/` (`backend/config/urls.py`); Django admin is not mounted. Auth: `ApiSessionAuthentication` (web cookie + CSRF), `DeviceBearerAuthentication` (mobile), `InstitutionBearerAuthentication` (API keys, `privacy`). Default pair `IsAuthenticated` + `HasPermissionCode` (`backend/core/permissions.py`) fails closed when an action is not mapped.

### 1.1 Apps: models, sync events, tasks, notices

| App | Business tables (Django models) | Sync event types handled | Celery tasks / beat | Notification codes |
|---|---|---|---|---|
| accounts | 6: AccessLog, Device, DeviceSession, Personnel, TokenPair, User | - | prune_ended_token_pairs; send_password_reset_email / beat: prune_ended_token_pairs (cron 30 3 * * *) | - |
| catalogs | 3: Catalog, CatalogItem, CatalogSnapshot | - | - | - |
| community | 6: CommunityActivity, CommunityActivityEvent, CommunityCommandReceipt, CommunitySourceCancellation, CommunitySourceLink, ComplaintIncidentLink | community.activity | - | - |
| field_sync | 3: CourierChange, FieldEvent, RejectionQuotaCounter | record.void | - | - |
| fleet | 4: FuelLoad, InspectionClearance, ResponsibilityLetter, ServiceRecord | fuel.load | - | - |
| geography | 13: Block, BlockVersion, ExcludedPointResolution, NextDayTask, PointVersion, Quadrant, QuadrantClosure, QuadrantVersion, ReleasePoint, ReleasePointVersion, SamplingPoint, ThirdPartyIntervention (+1 more) | - | - | - |
| incidents | 11: AutomaticIncidentOrigin, EscalationReceipt, Incident, IncidentBlocker, IncidentCommentSource, IncidentEvent, IncidentNoticeIntent, IncidentOrigin, IncidentReadCursor, IncidentTypeVersion, NoticePublicationReceipt | emergency.accident, incident.comment, incident.report | maintain_incidents; publish_incident_notices; recover_incident_notices / beat: maintain_incidents (cron * * * * *) | incident.created/comment/reassigned/severity_changed/closed/escalated; incident.critical_source/critical_review/severe_fault (`incidents/notices.py`) |
| inventory | 63: BagDisposition, BiologicalProtocolVersion, ConditionBreach, ConditionIncidentLink, ConditionReading, CourierTransitPolicyVersion, Discrepancy, DiscrepancyLine, DiscrepancyResolution, InventoryIntent, InventoryIntentExecution, Location (+51 more) | supplies.receive, supplies.reconcile, transfer.dispatch, transfer.receive | recover_condition_incidents / beat: recover_condition_incidents (60s) | - |
| lab | 55: BagReceipt, DailyRecountSample, DailyRecountSampleMember, DeliveryReceipt, EggAnnotation, EggAnnotationExport, EggAnnotationExportDownload, EggAnnotationExportItem, EggAnnotationExportStatus, EggCountAttempt, EggPaddle, ExternalLab (+43 more) | sample.collect | build_egg_annotation_export; close_due_lab_days; close_organization_days; expire_annotation_exports; recover_annotation_exports; recover_reception_incidents / beat: recover_annotation_exports (60s); expire_annotation_exports (3600s); recover_reception_incidents (60s); close_due_lab_days (cron 10 * * * *) | - |
| notifications | 8: EmailDeliveryAttempt, FieldEventNotification, FieldNotificationGeneration, Notification, NotificationContext, NotificationRead, OperationNotification, PreferenceVersion | - | generate_field_event_notifications; notify_silent_devices; recover_critical_email; recover_field_notifications; send_critical_notification_email / beat: notify_silent_devices (900s); recover_field_notifications (60s); recover_critical_email (60s) | field.event_rejected/event_in_review/critical_event; notification.system; shift.observed/approved/reply_received; relocation.pending/decided; permit.suspended; device.not_uploading (`notifications/codes.py`, `operations.py`) |
| organizations | 6: Center, CodeCounter, ConfigurationRevision, Membership, Organization, Profile | - | - | - |
| ovitraps | 13: Bag, BagLabel, Ovitrap, OvitrapIncidentLink, OvitrapLabel, OvitrapReading, OvitrapVoid, PhysicalOvitrapLineage, PlacementAttempt, RelocationDecision, RelocationProposal, RemovalAttempt (+1 more) | ovitrap.check, ovitrap.place, ovitrap.relocate, ovitrap.remove, ovitrap.replace | - | - |
| people | 18: ActionTrainingRequirementVersion, Certification, CertificationRevocation, EligibilityAssessmentReceipt, Evaluation, EvaluationAttempt, EvaluationCompletion, EvaluationNoticePolicyVersion, EvaluationRubric, EvaluationRubricVersion, EvaluationVoid, PeopleCommand (+6 more) | - | maintain_training_notices; publish_training_notice / beat: maintain_training_notices (300s) | training.certification_expired, training.third_adverse |
| platform_admin | 2: PlatformAdmin, PlatformAuditEntry | - | - | - |
| privacy | 10: ApiKey, ApiKeyEvent, ArcoRequest, DataTransferAuthorization, DataTransferRevocation, ExportJob, ExportLog, NoticeReceipt, NoticeVersion, PortalSettings | - | expire_export_jobs; recover_export_jobs; run_export_job / beat: recover_export_jobs (300s); expire_export_jobs (3600s) | - |
| releases | 9: Permit, PermitSuspension, PermitSuspensionNotice, PermitType, PermitVersion, Release, ReleaseDevice, ReleaseDeviceStatus, ReleaseSchedule | release.record | - | - |
| reporting | 1: LabelPrintReceipt | - | - | - |
| reviews | 13: HistoryPublicationReceipt, ReviewDecision, ReviewDependency, ReviewDependencyResolution, ReviewEffectReceipt, ReviewIncidentLink, ReviewItem, ReviewParentClaim, ReviewSafetyDisposition, ReviewSourceSnapshot, ReviewSubjectScope, ShiftDecision (+1 more) | - | - | - |
| rules | 3: BandVersion, RuleParameter, RuleParameterVersion | - | - | - |
| scheduling | 8: AssignmentVersion, RiskCategoryVersion, RiskImport, RiskImportApplication, RiskImportUpload, ScheduleRevision, ScheduledTask, TaskOwnership | - | - | - |
| shifts | 5: Motorcycle, MotorcycleBlockEvent, MotorcycleCheck, Shift, ShiftMotorcycleUse | shift.close, shift.motorcycle_change, shift.observation_reply, shift.open | - | - |
| tracks | 2: TrackSegment, TrackViewReceipt | track.segment | - | - |
| uploads | 6: AttachmentLink, Upload, UploadLease, UploadSanitizationFailure, UploadSource, UploadVerification | - | - | - |

Totals: 23 apps with models/tasks, 268 models, 22 sync event types, 22 Celery tasks, 13 beat entries. Apps with endpoints but no models or tasks (not in the table): `core`, `discovery`, `analytics` (read models); `tracks` has models but no URLs (segments arrive as `track.segment`). Every event type is schema version 1.

Sync event types registered in `field_sync.registry.HANDLERS`: `community.activity`, `emergency.accident`, `fuel.load`, `incident.comment`, `incident.report`, `ovitrap.check`, `ovitrap.place`, `ovitrap.relocate`, `ovitrap.remove`, `ovitrap.replace`, `record.void`, `release.record`, `sample.collect`, `shift.close`, `shift.motorcycle_change`, `shift.observation_reply`, `shift.open`, `supplies.receive`, `supplies.reconcile`, `track.segment`, `transfer.dispatch`, `transfer.receive`. Events that skip the open-shift check (`checks_shift=False`): `incident.comment`, `record.void`, `shift.close`, `shift.motorcycle_change`, `shift.observation_reply`, `shift.open`, `track.segment`, `transfer.dispatch`, `transfer.receive`.

### 1.2 Endpoints by app

Paths are relative to `/api/v1`; `{}` = path param. Cell format `METHOD:action=permission [callers]`. Rows group the URLs of one resource and view class (list, detail and custom actions).

**accounts**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/auth/…` | `/auth/csrf/` GET=AllowAny [W] | CsrfView |
| `/auth/…` | `/auth/login/` POST=AllowAny [WM] | LoginView |
| `/auth/…` | `/auth/refresh/` POST=AllowAny [M] | RefreshView |
| `/auth/…` | `/auth/logout/` POST=AllowAny [W] | LogoutView |
| `/auth/…` | `/auth/password-change/` POST=IsAuthenticated [W] | PasswordChangeView |
| `/auth/…` | `/auth/password-reset/` POST=AllowAny [W] | PasswordResetView |
| `/auth/…` | `/auth/password-reset/confirm/` POST=AllowAny [W] | PasswordResetConfirmView |
| `/devices/…` | `/devices/` GET:list=device.read [W]<br>`/devices/{}/` GET:retrieve=device.read [-]<br>`/devices/{}/revoke/` POST:revoke=device.revoke [-] | DeviceViewSet |
| `/users/…` | `/users/` GET:list=user.read [W]; POST:create=user.create [W]<br>`/users/operational/` GET:operational=user.operational_read [W]<br>`/users/{}/` GET:retrieve=user.read [W]; PATCH:partial_update=user.update [W]<br>`/users/{}/deactivate/` POST:deactivate=user.deactivate [W]<br>`/users/{}/reveal-rfc/` POST:reveal_rfc=user.reveal_rfc [W]<br>`/users/{}/revoke-device-sessions/` POST:revoke_device_sessions=user.revoke_device_sessions [W]<br>`/users/{}/temporary-password/` POST:temporary_password=user.update [W] | UserViewSet |
| `/lookups/…` | `/lookups/users/` GET:list=any(user.lookup|user.operational_read|user.read) [W]<br>`/lookups/users/{}/` GET:retrieve=any(user.lookup|user.operational_read|user.read) [W] | UserLookupViewSet |
| `/access-log/…` | `/access-log/` GET:list=access_log.read [W] | AccessLogViewSet |

**analytics**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/dashboards/…` | `/dashboards/operations/` GET:operations=analytics.operations.read [W]<br>`/dashboards/compare/` GET:compare=metric perm (FigureComparisonPermission) [W] | FigureDashboardViewSet |
| `/dashboards/…` | `/dashboards/prevalence/` GET:prevalence=analytics.wolbachia.read [W] | PrevalenceDashboardViewSet |
| `/dashboards/…` | `/dashboards/entomology/` GET:entomology=analytics.entomology.read [W] | W53DashboardViewSet |
| `/analytics/…` | `/analytics/operations/` GET:operations=analytics.operations.read [-]<br>`/analytics/entomology/` GET:entomology=analytics.entomology.read [-]<br>`/analytics/wolbachia-prevalence/` GET:wolbachia=analytics.wolbachia.read [-]<br>`/analytics/comparison/` GET:comparison=metric perm (ComparisonPermission) [W] | AnalyticsViewSet |

**catalogs**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/field/…` | `/field/catalog/` GET:list=catalog.read [M] | CatalogSnapshotViewSet |
| `/catalogs/…` | `/catalogs/` GET:list=catalog.read [W] | CatalogViewSet |
| `/catalogs/…` | `/catalogs/{}/items/` GET:list=catalog.read [W]; POST:create=catalog_item.create [W]<br>`/catalogs/{}/items/reorder/` POST:reorder=catalog_item.update [W]<br>`/catalogs/{}/items/{}/` GET:retrieve=catalog.read [W]; PATCH:partial_update=catalog_item.update [W]<br>`/catalogs/{}/items/{}/activate/` POST:activate=catalog_item.activate [W]<br>`/catalogs/{}/items/{}/deactivate/` POST:deactivate=catalog_item.deactivate [W] | CatalogItemViewSet |

**community**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/community-activities/…` | `/community-activities/` GET:list=community_activity.read [W]; POST:create=community_activity.create [W]<br>`/community-activities/zone-options/` GET:zone_options=community_activity.read [WM]<br>`/community-activities/{}/` GET:retrieve=community_activity.read [-]<br>`/community-activities/{}/void/` POST:void=community_activity.void [W] | CommunityActivityViewSet |

**core**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/health/…` | `/health/` GET=AllowAny [-] | HealthView |

**discovery**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/home/…` | `/home/summary/` GET:summary=home.read [W] | DiscoveryViewSet |
| `/search/…` | `/search/` GET:search=home.read [W] | DiscoveryViewSet |
| `/records/…` | `/records/{}/{}/history/` GET:history=home.read [W] | DiscoveryViewSet |

**field_sync**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/field/…` | `/field/sync/` POST:create=field_event.sync [M] | FieldSyncViewSet |
| `/field/…` | `/field/zones/` GET:list=field.bootstrap [M] | FieldZonesViewSet |
| `/field/…` | `/field/bootstrap/` GET:list=field.bootstrap [M] | FieldBootstrapViewSet |

**fleet**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/motorcycles/…` | `/motorcycles/{}/clear-fault/` POST:create=motorcycle.service_clear [W] | ClearanceViewSet |
| `/motorcycles/…` | `/motorcycles/{}/services/` GET:list=motorcycle.read [W]; POST:create=motorcycle.manage [W]<br>`/motorcycles/{}/services/{}/void/` POST:void=motorcycle.manage [W] | ServiceViewSet |
| `/motorcycles/…` | `/motorcycles/{}/responsibility-letters/` GET:list=motorcycle.read [W]; POST:create=motorcycle.manage [W]<br>`/motorcycles/{}/responsibility-letters/{}/void/` POST:void=motorcycle.manage [W] | LetterViewSet |
| `/fuel-loads/…` | `/fuel-loads/` GET:list=motorcycle.read [W] | FuelLoadViewSet |

**geography**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/map-tiles/…` |  | MapTilesView |
| `/quadrants/…` | `/quadrants/` GET:list=quadrant.read [W]; POST:create=quadrant.publish [W]<br>`/quadrants/{}/` GET:retrieve=quadrant.read [W]<br>`/quadrants/{}/close/` POST:close=quadrant.close [W]<br>`/quadrants/{}/closure/` GET:closure=quadrant.close [W]<br>`/quadrants/{}/closure/plan-removals/` POST:plan_removals=quadrant.close [W]<br>`/quadrants/{}/versions/` GET:versions=quadrant.read [W]; POST:publish_version=quadrant.publish [W] | QuadrantViewSet |
| `/lookups/…` | `/lookups/quadrants/` GET:list=any(quadrant.lookup|quadrant.read) [W]<br>`/lookups/quadrants/{}/` GET:retrieve=any(quadrant.lookup|quadrant.read) [W] | QuadrantLookupViewSet |
| `/lookups/…` | `/lookups/blocks/` GET:list=any(quadrant.lookup|quadrant.read) [W]<br>`/lookups/blocks/{}/` GET:retrieve=any(quadrant.lookup|quadrant.read) [-] | BlockLookupViewSet |
| `/blocks/…` | `/blocks/` GET:list=quadrant.read [W]; POST:create=quadrant.publish [W]<br>`/blocks/suggestion/` GET:suggestion=quadrant.read [W]<br>`/blocks/{}/` GET:retrieve=quadrant.read [W]<br>`/blocks/{}/versions/` GET:versions=quadrant.read [W]; POST:publish_version=quadrant.publish [W] | BlockViewSet |
| `/sampling-points/…` | `/sampling-points/` GET:list=quadrant.read [W]; POST:create=sampling_point.create [W]<br>`/sampling-points/{}/` GET:retrieve=quadrant.read [W]<br>`/sampling-points/{}/versions/` GET:versions=quadrant.read [W]; POST:publish_version=sampling_point.create [W] | SamplingPointViewSet |
| `/release-points/…` | `/release-points/` GET:list=quadrant.read [W]; POST:create=quadrant.publish [W]<br>`/release-points/{}/` GET:retrieve=quadrant.read [-]<br>`/release-points/{}/move/` POST:move=quadrant.publish [W] | ReleasePointViewSet |
| `/third-party-interventions/…` | `/third-party-interventions/` GET:list=intervention.read [W]; POST:create=intervention.create [W] | InterventionViewSet |

**incidents**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/incidents/…` | `/incidents/` GET:list=incident.read [W]; POST:create=incident.create [W]<br>`/incidents/context-options/` GET:context_options=incident.read [W]<br>`/incidents/mine/` GET:mine=incident.read [M]<br>`/incidents/{}/` GET:retrieve=incident.read [W]<br>`/incidents/{}/change-severity/` POST:change_severity=incident.reassign [W]<br>`/incidents/{}/close/` POST:close=incident.close [W]<br>`/incidents/{}/comments/` POST:comments=incident.create [W]<br>`/incidents/{}/owner-options/` GET:owner_options=incident.read [W]<br>`/incidents/{}/read-cursor/` POST:read_cursor=incident.read [M]<br>`/incidents/{}/reassign/` POST:reassign=incident.reassign [W]<br>`/incidents/{}/void/` POST:void=incident.close [W] | IncidentViewSet |
| `/incident-types/…` | `/incident-types/` GET:list=incident.read [WM]; POST:create=incident.manage_type [WM]<br>`/incident-types/owner-options/` GET:owner_options=incident.manage_type [W]<br>`/incident-types/unconfigured-items/` GET:unconfigured_items=incident.manage_type [W]<br>`/incident-types/{}/` PATCH:partial_update=incident.manage_type [W]<br>`/incident-types/{}/versions/` GET:versions=incident.manage_type [W] | IncidentTypeViewSet |

**inventory**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/supply-types/…` | `/supply-types/` GET:list=supply_type.read [W]; POST:create=supply_type.create [W]<br>`/supply-types/protocol-incident-type-options/` GET:protocol_incident_type_options=supply_type.create [W]<br>`/supply-types/{}/` GET:retrieve=supply_type.read [W]; PATCH:partial_update=supply_type.update [W]<br>`/supply-types/{}/deactivate/` POST:deactivate=supply_type.deactivate [W] | SupplyTypeViewSet |
| `/locations/…` | `/locations/` GET:list=location.read [W]; POST:create=location.create [W]<br>`/locations/owner-options/` GET:owner_options=location.create [W]<br>`/locations/placement-options/` GET:placement_options=location.create [W]<br>`/locations/{}/` GET:retrieve=location.read [W]; PATCH:partial_update=location.update [W]<br>`/locations/{}/movements/` GET:movements=location.read [W]<br>`/locations/{}/stock/` GET:stock=location.read [W] | LocationViewSet |
| `/lots/…` | `/lots/` GET:list=lot.read [W]; POST:create=lot.create [W]<br>`/lots/{}/` GET:retrieve=lot.read [W]; PATCH:partial_update=lot.update [W]<br>`/lots/{}/condition-status/` GET:condition_status=lot.read [W]<br>`/lots/{}/conditions/` GET:conditions=lot.read [W]; POST:create_condition=condition.create [W] | LotViewSet |
| `/transfers/…` | `/transfers/` GET:list=transfer.read [W]; POST:create=transfer.create [W]<br>`/transfers/preparation-locations/` GET:preparation_locations=any(transfer.create|transfer.dispatch) [W]<br>`/transfers/preparation-stock/` GET:preparation_stock=any(transfer.create|transfer.dispatch) [W]<br>`/transfers/{}/` GET:retrieve=transfer.read [W]<br>`/transfers/{}/dispatch/` POST:dispatch_custody=transfer.dispatch [W]<br>`/transfers/{}/receive/` POST:receive=transfer.receive [W]<br>`/transfers/{}/resolve-code/` GET:resolve_code=transfer.receive [W] | TransferViewSet |
| `/discrepancies/…` | `/discrepancies/` GET:list=discrepancy.read [W]<br>`/discrepancies/{}/` GET:retrieve=discrepancy.read [W]<br>`/discrepancies/{}/close/` POST:close=discrepancy.close [W] | DiscrepancyViewSet |
| `/courier-assignments/…` | `/courier-assignments/` GET:list=any(inventory.allocate|inventory.reconcile|supply_assignment.receive|supply_assignment.reconcile) [W]; POST:create=inventory.allocate [W]<br>`/courier-assignments/suggestion/` GET:suggestion=inventory.allocate [W]<br>`/courier-assignments/{}/` GET:retrieve=any(inventory.allocate|inventory.reconcile|supply_assignment.receive|supply_assignment.reconcile) [W]; PATCH:partial_update=inventory.allocate [W]<br>`/courier-assignments/{}/release/` POST:release=inventory.allocate [W]<br>`/courier-assignments/{}/release-cancellations/` POST:release_cancellations=inventory.allocate [W] | SupplyAssignmentViewSet |
| `/reconciliations/…` | `/reconciliations/` GET:list=any(inventory.reconcile|supply_assignment.reconcile) [W]<br>`/reconciliations/{}/` GET:retrieve=any(inventory.reconcile|supply_assignment.reconcile) [-]<br>`/reconciliations/{}/returns/accept/` POST:accept_return=inventory.reconcile [W]<br>`/reconciliations/{}/justify/` POST:justify=inventory.reconcile [W] | SupplyReconciliationViewSet |
| `/inventory-intents/…` | `/inventory-intents/` POST:create=any(inventory.allocate|inventory.reconcile|inventory.write_off|bag.dispose) [W]<br>`/inventory-intents/{}/` GET:retrieve=any(inventory.allocate|inventory.reconcile|inventory.write_off|bag.dispose) [-] | InventoryIntentViewSet |
| `/write-offs/…` | `/write-offs/` GET:list=any(inventory.write_off|bag.dispose) [W]; POST:create=any(inventory.write_off|bag.dispose) [W]<br>`/write-offs/{}/` GET:retrieve=any(inventory.write_off|bag.dispose) [-]<br>`/write-offs/{}/void/` POST:void=any(inventory.write_off|bag.dispose) [W] | WriteOffViewSet |
| `/supply-discrepancies/…` | `/supply-discrepancies/` GET:list=inventory.reconcile [W]<br>`/supply-discrepancies/{}/` GET:retrieve=inventory.reconcile [W] | SupplyDiscrepancyViewSet |
| `/supply-types/…` | `/supply-types/{}/transit-policies/` GET:list=any(supply_type.update|inventory.allocate|inventory.reconcile|supply_assignment.receive|supply_assignment.reconcile) [-]; POST:create=supply_type.update [-] | TransitConfigurationViewSet |
| `/supply-types/…` | `/supply-types/{}/material-mappings/` GET:list=any(supply_type.update|inventory.allocate|inventory.reconcile|supply_assignment.receive|supply_assignment.reconcile) [-]; POST:create=supply_type.update [-] | MaterialMappingViewSet |

**lab**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/wolbachia-samples/…` | `/wolbachia-samples/` GET:list=sample.read [W]<br>`/wolbachia-samples/{}/` GET:retrieve=sample.read [-]<br>`/wolbachia-samples/{}/receive/` POST:receive=sample.receive [W]<br>`/wolbachia-samples/{}/results/` POST:results=sample.result_create [W] | SampleViewSet |
| `/lab/…` | `/lab/egg-annotation-exports/` GET:list=egg_annotation.export [W]; POST:create=egg_annotation.export [W]<br>`/lab/egg-annotation-exports/{}/` GET:retrieve=egg_annotation.export [-]<br>`/lab/egg-annotation-exports/{}/download/` GET:download=egg_annotation.export [W] | EggAnnotationExportViewSet |
| `/egg-annotations/…` | `/egg-annotations/` GET:list=egg_count.read [-]<br>`/egg-annotations/{}/` GET:retrieve=egg_count.read [-] | EggAnnotationViewSet |
| `/uieb-shipments/…` | `/uieb-shipments/` GET:list=shipment.read [W]; POST:create=shipment.create [W]<br>`/uieb-shipments/{}/` GET:retrieve=shipment.read [-]<br>`/uieb-shipments/{}/void/` POST:void=shipment.void [-] | UiebShipmentViewSet |
| `/material-requests/…` | `/material-requests/` GET:list=material_request.read [W]; POST:create=material_request.create [W]<br>`/material-requests/{}/` GET:retrieve=material_request.read [-]<br>`/material-requests/{}/cenaprece-notification/` POST:cenaprece_notification=material_request.notify [-]<br>`/material-requests/{}/deliver/` POST:deliver=material_request.deliver [-]<br>`/material-requests/{}/void/` POST:void=material_request.void [-] | MaterialRequestViewSet |
| `/recounts/…` | `/recounts/` GET:list=any(recount.create|recount.adjudicate) [W]<br>`/recounts/{}/adjudicate/` POST:adjudicate=any(recount.create|recount.adjudicate) [-]<br>`/recounts/{}/claim/` POST:claim=recount.create [W]<br>`/recounts/{}/independence-attestations/` POST:independence_attestations=recount.adjudicate [-] | RecountViewSet |
| `/lab-qa-policy/…` | `/lab-qa-policy/` GET:list=lab_method.read [-]<br>`/lab-qa-policy/versions/` POST:versions=lab_method.manage [-] | LabQAPolicyViewSet |
| `/egg-paddles/…` | `/egg-paddles/` GET:list=egg_paddle.reuse [W]; POST:create=egg_paddle.reuse [W]<br>`/egg-paddles/{}/bindings/` POST:bindings=egg_paddle.reuse [-]<br>`/egg-paddles/{}/reuses/` GET:reuses=egg_paddle.reuse [-]; POST:reuses=egg_paddle.reuse [-] | EggPaddleViewSet |
| `/egg-counts/…` | `/egg-counts/` GET:list=egg_count.read [W]<br>`/egg-counts/queue/` GET:queue=egg_count.create [W]<br>`/egg-counts/{}/` GET:retrieve=egg_count.read [-]<br>`/egg-counts/{}/annotation/` GET:annotation=egg_count.read [W]<br>`/egg-counts/{}/void/` POST:void=egg_count.void [W]<br>`/egg-counts/{}/void-context/` GET:void_context=egg_count.void [W] | EggCountViewSet |
| `/lab-rejections/…` | `/lab-rejections/` GET:list=egg_count.read [-]<br>`/lab-rejections/{}/` GET:retrieve=egg_count.read [-]<br>`/lab-rejections/{}/void/` POST:void=egg_count.void [-]<br>`/lab-rejections/{}/void-context/` GET:void_context=egg_count.void [-] | LabRejectionViewSet |
| `/lab-receptions/…` | `/lab-receptions/` GET:list=bag.receive [W] | LabReceptionViewSet |
| `/lab-reception-discrepancies/…` | `/lab-reception-discrepancies/` GET:list=bag.receive [W]<br>`/lab-reception-discrepancies/{}/` GET:retrieve=bag.receive [-] | LabDiscrepancyViewSet |
| `/lab-methods/…` | `/lab-methods/` GET:list=lab_method.read [-]; POST:create=lab_method.manage [-]<br>`/lab-methods/{}/` GET:retrieve=lab_method.read [-]<br>`/lab-methods/{}/versions/{}/verify/` POST:verify=lab_method.verify [-]<br>`/lab-methods/{}/versions/` GET:versions=lab_method.read [-]; POST:publish_version=lab_method.manage [-]<br>`/lab-methods/{}/versions/{}/withdraw/` POST:withdraw=lab_method.verify [-] | LabMethodViewSet |
| `/lab-reception-incident-policy/…` | `/lab-reception-incident-policy/` GET:list=incident.manage_type [-]<br>`/lab-reception-incident-policy/versions/` POST:versions=incident.manage_type [-] | ReceptionPolicyViewSet |
| `/external-labs/…` | `/external-labs/` GET:list=pcr.read [W]; POST:create=pcr.manage [W]<br>`/external-labs/{}/` GET:retrieve=pcr.read [W]; PATCH:partial_update=pcr.manage [W] | ExternalLabViewSet |
| `/pcr-batches/…` | `/pcr-batches/` GET:list=pcr.read [W]; POST:create=pcr.manage [W]<br>`/pcr-batches/eligible-samples/facets/` GET:eligible_facets=pcr.manage [W]<br>`/pcr-batches/eligible-samples/` GET:eligible_samples=pcr.manage [W]<br>`/pcr-batches/summary/` GET:summary=pcr.read [W]<br>`/pcr-batches/{}/` GET:retrieve=pcr.read [W]<br>`/pcr-batches/{}/close/` POST:close=pcr.manage [W]<br>`/pcr-batches/{}/events/{}/evidence/` GET:evidence=pcr.read [W]<br>`/pcr-batches/{}/ready/` POST:ready=pcr.manage [W]<br>`/pcr-batches/{}/receive/` POST:receive=pcr.manage [W]<br>`/pcr-batches/{}/reports/{}/file/` GET:report_file=pcr.read [W]<br>`/pcr-batches/{}/reports/` POST:reports=pcr.manage [W]<br>`/pcr-batches/{}/results/` POST:results=pcr.manage [W]<br>`/pcr-batches/{}/results-preview/` POST:results_preview=pcr.manage [W]<br>`/pcr-batches/{}/results-template/` GET:results_template=pcr.manage [W]<br>`/pcr-batches/{}/ship/` POST:ship=pcr.manage [W]<br>`/pcr-batches/{}/undo/` POST:undo=pcr.manage [W]<br>`/pcr-batches/{}/void/` POST:void=pcr.manage [W]<br>`/pcr-batches/{}/results/{}/void/` POST:void_result=pcr.manage [W] | PcrBatchViewSet |
| `/recount-requests/…` | `/recount-requests/` GET:list=egg_count.read [-] | RecountRequestViewSet |
| `/larval-surveys/…` | `/larval-surveys/` GET:list=larval_survey.read [-]; POST:create=larval_survey.create [-]<br>`/larval-surveys/{}/` GET:retrieve=larval_survey.read [-]<br>`/larval-surveys/{}/void/` POST:void=larval_survey.void [-] | LarvalSurveyViewSet |
| `/larval-protocols/…` | `/larval-protocols/` GET:list=larval_survey.read [-] | LarvalProtocolViewSet |
| `/larval-module/…` | `/larval-module/` GET:list=larval_survey.read [-]; POST:create=larval_module.enable [-] | LarvalModuleViewSet |

**notifications**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/notifications/…` | `/notifications/` GET:list=notification.read [W]<br>`/notifications/read-all/` POST:read_all=notification.read [W]<br>`/notifications/{}/read/` POST:read=notification.read [W] | NotificationViewSet |
| `/me/…` | `/me/notification-preferences/` GET:retrieve=notification.read [W]; PATCH:partial_update=notification_preference.update [W] | NotificationPreferencesViewSet |

**organizations**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/me/…` | `/me/` GET=IsAuthenticated [WM] | MeView |
| `/organization/…` | `/organization/` GET:retrieve=organization.read [W]; PATCH:partial_update=organization.update [W]<br>`/organization/logo/` GET:logo=organization.read [W]; POST:upload_logo=organization.update [W] | OrganizationViewSet |
| `/centers/…` | `/centers/` GET:list=center.read [W]; POST:create=center.create [W]<br>`/centers/{}/` GET:retrieve=center.read [W]; PATCH:partial_update=center.update [W]<br>`/centers/{}/deactivate/` POST:deactivate=center.deactivate [W]<br>`/centers/{}/move-motorcycles/` POST:move_motorcycles=motorcycle.manage [W]<br>`/centers/{}/move-stock/` POST:move_stock=transfer.create [W]<br>`/centers/{}/reactivate/` POST:reactivate=center.deactivate [W]<br>`/centers/{}/readiness/` GET:readiness=center.deactivate [W] | CenterViewSet |
| `/roles/…` | `/roles/` GET:list=role.read [W]; POST:create=role.update [W]<br>`/roles/{}/` GET:retrieve=role.read [W]<br>`/roles/{}/permissions/` PUT:permissions=role.update [W] | ProfileViewSet |
| `/memberships/…` | `/memberships/` GET:list=role.read [W]; POST:create=role.update [W]<br>`/memberships/{}/` GET:retrieve=role.read [W]<br>`/memberships/{}/change-scope/` POST:change_scope=role.update [W] | MembershipViewSet |

**ovitraps**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/ovitraps/…` | `/ovitraps/` GET:list=ovitrap.read [W]<br>`/ovitraps/{}/` GET:retrieve=ovitrap.read [W]<br>`/ovitraps/{}/history/` GET:history=ovitrap.read [W] | OvitrapViewSet |
| `/readings/…` | `/readings/` GET:list=reading.read [W]<br>`/readings/{}/` GET:retrieve=reading.read [W]<br>`/readings/{}/receive/` POST:receive=bag.receive [W] | ReadingViewSet |
| `/bags/…` | `/bags/` GET:list=reading.read [W]<br>`/bags/receive/` POST:receive=bag.receive [W]<br>`/bags/{}/trace/` GET:trace=reading.read [W]<br>`/bags/{}/` GET:retrieve=reading.read [W]<br>`/bags/{}/counts/` POST:counts=egg_count.create [W]<br>`/bags/{}/mark-missing/` POST:mark_missing=bag.receive [W]<br>`/bags/{}/recount/` POST:recount=recount.create [-]<br>`/bags/{}/rejections/` POST:rejections=lab_rejection.create [-] | BagViewSet |
| `/ovitrap-labels/…` | `/ovitrap-labels/` POST:create=lot.create [W]<br>`/ovitrap-labels/unplaced/` GET:unplaced=lot.create [W] | OvitrapLabelViewSet |
| `/field/…` | `/field/ovitrap-labels/` GET:list=field.bootstrap [M] | FieldOvitrapLabelViewSet |
| `/bag-labels/…` | `/bag-labels/` POST:create=lot.create [W]<br>`/bag-labels/unused/` GET:unused=lot.create [W] | BagLabelViewSet |
| `/field/…` | `/field/bag-labels/` GET:list=field.bootstrap [M] | FieldBagLabelViewSet |
| `/relocations/…` | `/relocations/` GET:list=relocation.read [W]<br>`/relocations/{}/approve/` POST:approve=relocation.decide [W]<br>`/relocations/{}/reject/` POST:reject=relocation.decide [W] | RelocationViewSet |
| `/ovitrap-removals/…` | `/ovitrap-removals/{}/resolve/` POST:resolve=removal.resolve [W] | RemovalViewSet |
| `/field/…` | `/field/ovitrap-advisories/{}/` GET:retrieve=field.bootstrap [M] | FieldOvitrapAdvisoryViewSet |

**people**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/trainings/…` | `/trainings/` GET:list=any(training.read|training.manage) [W]; POST:create=training.manage [W]<br>`/trainings/{}/versions/` GET:versions=any(training.read|training.manage) [W]; POST:publish_version=training.manage [W] | TrainingViewSet |
| `/training-requirements/…` | `/training-requirements/` GET:list=any(training.read|training.manage) [W]<br>`/training-requirements/{}/versions/` POST:publish_version=training.manage [W] | RequirementViewSet |
| `/users/…` | `/users/{}/trainings/` GET:list=any(training.read|training.manage) [WM]; POST:create=training.manage [WM]<br>`/users/{}/trainings/{}/revoke/` POST:revoke=training.manage [-]<br>`/users/{}/trainings/{}/revocations/` GET:revocations=training.manage [-] | CertificationViewSet |
| `/evaluation-rubrics/…` | `/evaluation-rubrics/` GET:list=any(evaluation.create|evaluation.read|training.manage) [W]; POST:create=training.manage [W]<br>`/evaluation-rubrics/{}/versions/` GET:versions=any(evaluation.create|evaluation.read|training.manage) [W]; POST:publish_version=training.manage [W] | RubricViewSet |
| `/evaluation-notice-policy/…` | `/evaluation-notice-policy/` GET:list=evaluation.read [W]<br>`/evaluation-notice-policy/versions/` POST:publish_version=training.manage [-] | NoticePolicyViewSet |
| `/evaluations/…` | `/evaluations/` GET:list=evaluation.read [WM]; POST:create=evaluation.create [WM]<br>`/evaluations/{}/` GET:retrieve=evaluation.read [-]<br>`/evaluations/{}/correction-frame/` GET:correction_frame=evaluation.create [-]<br>`/evaluations/{}/revisions/` POST:revise=evaluation.create [-]<br>`/evaluations/{}/void/` POST:void=evaluation.create [-]<br>`/evaluations/{}/attempts/` GET:attempts=evaluation.read [W] | EvaluationViewSet |
| `/users/…` | `/users/{}/evaluation-notices/` GET:list=evaluation.read [-] | NoticeOutcomeViewSet |
| `/users/…` | `/users/{}/eligibility/` GET:retrieve=training.read [W] | EligibilityViewSet |

**platform_admin**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/platform/…` | `/platform/availability/` GET=IsAuthenticated/IsPlatformAdmin [W] | PlatformAvailabilityView |
| `/platform/…` | `/platform/organizations/` GET:list=IsAuthenticated/IsPlatformAdmin [W]; POST:create=IsAuthenticated/IsPlatformAdmin [W]<br>`/platform/organizations/{}/` GET:retrieve=IsAuthenticated/IsPlatformAdmin [W]<br>`/platform/organizations/{}/admins/` POST:admins=IsAuthenticated/IsPlatformAdmin [W]<br>`/platform/organizations/{}/apply-defaults/` POST:apply_defaults=IsAuthenticated/IsPlatformAdmin [W]<br>`/platform/organizations/{}/centers/` POST:centers=IsAuthenticated/IsPlatformAdmin [W]<br>`/platform/organizations/{}/logo/` GET:logo=IsAuthenticated/IsPlatformAdmin [W]; POST:logo=IsAuthenticated/IsPlatformAdmin [W]<br>`/platform/organizations/{}/reactivate/` POST:reactivate=IsAuthenticated/IsPlatformAdmin [W]<br>`/platform/organizations/{}/suspend/` POST:suspend=IsAuthenticated/IsPlatformAdmin [W] | PlatformOrganizationViewSet |

**privacy**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/privacy-notice/…` | `/privacy-notice/` GET=IsAuthenticated [-] | PrivacyNoticeView |
| `/privacy-notice/…` | `/privacy-notice/acknowledgments/` POST=IsAuthenticated [-] | PrivacyNoticeAcknowledgmentView |
| `/institution/…` | `/institution/{}/` GET=IsAuthenticated [-] | InstitutionIndicatorView |
| `/portal/…` | `/portal/{}/` GET=AllowAny [W] | PortalHomeView |
| `/portal/…` | `/portal/{}/releases-by-week/` GET=AllowAny [W] | PortalReleasesByWeekView |
| `/portal/…` | `/portal/{}/logo/` GET=AllowAny [-] | PortalLogoView |
| `/portal/…` | `/portal/{}/coverage/` GET=AllowAny [W] | PortalCoverageView |
| `/retention/…` | `/retention/` GET:overview=access_log.read [W] | RetentionViewSet |
| `/data-transfers/…` | `/data-transfers/` GET:list=transfer_authorization.read [W]; POST:create=transfer_authorization.manage [W]<br>`/data-transfers/{}/` GET:retrieve=transfer_authorization.read [-]<br>`/data-transfers/{}/revoke/` POST:revoke=transfer_authorization.manage [W] | TransferAuthorizationViewSet |
| `/export/…` | `/export/` GET:list=export.run [W] | ExportViewSet |
| `/export-jobs/…` | `/export-jobs/{}/` GET:retrieve=export.run [W]<br>`/export-jobs/{}/download/` GET:download=export.run [W] | ExportJobViewSet |
| `/export-log/…` | `/export-log/` GET:list=access_log.read [W] | ExportLogViewSet |
| `/arco-requests/…` | `/arco-requests/` GET:list=arco_request.read [W]; POST:create=arco_request.manage [W]<br>`/arco-requests/{}/` GET:retrieve=arco_request.read [W]; PATCH:partial_update=arco_request.manage [W]<br>`/arco-requests/{}/resolve/` POST:resolve=arco_request.manage [W] | ArcoRequestViewSet |
| `/portal-settings/…` | `/portal-settings/` GET:list=portal.manage [W]<br>`/portal-settings/update/` PUT:replace=portal.manage [W] | PortalSettingsViewSet |
| `/api-keys/…` | `/api-keys/` GET:list=api_key.read [W]; POST:create=api_key.manage [W]<br>`/api-keys/{}/` GET:retrieve=api_key.read [-]<br>`/api-keys/{}/revoke/` POST:revoke=api_key.manage [W] | ApiKeyViewSet |

**releases**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/permit-types/…` | `/permit-types/` GET:list=permit.manage [W]; POST:create=permit.manage [W] | PermitTypeViewSet |
| `/permits/…` | `/permits/` GET:list=permit.manage [W]; POST:create=permit.manage [W]<br>`/permits/{}/` GET:retrieve=permit.manage [W]<br>`/permits/{}/versions/{}/document/` GET:document=permit.manage [W]<br>`/permits/{}/schedule/` POST:schedule=schedule.manage [W]<br>`/permits/{}/suspend/` POST:suspend=permit.suspend [W]<br>`/permits/{}/versions/` POST:versions=permit.manage [W] | PermitViewSet |
| `/release-devices/…` | `/release-devices/` GET:list=release.read [W]; POST:create=permit.manage [W]<br>`/release-devices/bulk/` POST:bulk=permit.manage [W]<br>`/release-devices/{}/` GET:retrieve=release.read [-]<br>`/release-devices/{}/status/` POST:change_status=permit.manage [W] | ReleaseDeviceViewSet |
| `/releases/…` | `/releases/` GET:list=release.read [W]<br>`/releases/{}/` GET:retrieve=release.read [W] | ReleaseViewSet |

**reporting**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/lots/…` | `/lots/{}/labels/` GET:labels=lot.label [-]<br>`/lots/{}/label-prints/` GET:prints=lot.label [-] | LotLabelViewSet |
| `/ovitraps/…` | `/ovitraps/{}/labels/` GET:labels=ovitrap.label [-]<br>`/ovitraps/{}/label-prints/` GET:prints=ovitrap.label [-] | OvitrapLabelViewSet |
| `/bags/…` | `/bags/{}/labels/` GET:labels=bag.label [-]<br>`/bags/{}/label-prints/` GET:prints=bag.label [-] | BagLabelViewSet |
| `/release-devices/…` | `/release-devices/{}/labels/` GET:labels=release_device.label [-]<br>`/release-devices/{}/label-prints/` GET:prints=release_device.label [-] | ReleaseDeviceLabelViewSet |
| `/wolbachia-samples/…` | `/wolbachia-samples/{}/labels/` GET:labels=sample.label [-]<br>`/wolbachia-samples/{}/label-prints/` GET:prints=sample.label [-] | SampleLabelViewSet |

**reviews**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/review-items/…` | `/review-items/` GET:list=review_item.read [W]<br>`/review-items/{}/` GET:retrieve=review_item.read [W]<br>`/review-items/{}/accept/` POST:accept=review_item.decide [W]<br>`/review-items/{}/open-incident/` POST:open_incident=review_item.decide [W]<br>`/review-items/{}/void/` POST:void=review_item.decide [W] | ReviewItemViewSet |

**rules**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/entomology-band-versions/…` | `/entomology-band-versions/` GET:list=entomology_band_version.read [W]; POST:create=entomology_band_version.create [W]<br>`/entomology-band-versions/{}/` GET:retrieve=entomology_band_version.read [-] | EntomologyBandVersionViewSet |
| `/field/…` | `/field/rules/` GET:list=rule_parameter.read [M] | RulesSnapshotViewSet |
| `/rule-parameters/…` | `/rule-parameters/` GET:list=rule_parameter.read [W]<br>`/rule-parameters/{}/` GET:retrieve=rule_parameter.read [W] | RuleParameterViewSet |
| `/rule-parameters/…` | `/rule-parameters/{}/versions/` GET:list=rule_parameter_version.read [W]; POST:create=rule_parameter_version.create [W]<br>`/rule-parameters/{}/versions/{}/` GET:retrieve=rule_parameter_version.read [-]<br>`/rule-parameters/{}/versions/{}/void/` POST:void=rule_parameter_version.void [W] | RuleParameterVersionViewSet |

**scheduling**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/quadrant-assignments/…` | `/quadrant-assignments/history/` GET:list=schedule.read [W] | AssignmentHistoryViewSet |
| `/quadrant-assignments/…` | `/quadrant-assignments/` GET:list=schedule.read [W]; PUT:update=schedule.manage [W] | AssignmentViewSet |
| `/risk-category-import-uploads/…` | `/risk-category-import-uploads/` POST:create=risk_import.apply [W] | UploadViewSet |
| `/risk-category-imports/…` | `/risk-category-imports/` POST:create=risk_import.apply [W]<br>`/risk-category-imports/{}/apply/` POST:apply=risk_import.apply [W] | ImportViewSet |
| `/risk-categories/…` | `/risk-categories/` GET:list=schedule.read [W] | RiskCategoryViewSet |
| `/schedule/…` | `/schedule/` GET:list=schedule.read [W]<br>`/schedule/generate/` POST:generate=schedule.manage [W]<br>`/schedule/reassign-pending/` POST:reassign_pending=schedule.manage [W] | ScheduleViewSet |

**shifts**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/shifts/…` | `/shifts/` GET:list=shift.read [W]<br>`/shifts/positions/` GET:positions=courier_track.read [W]<br>`/shifts/{}/` GET:retrieve=shift.read [W]<br>`/shifts/{}/approve/` POST:approve=shift.validate [W]<br>`/shifts/{}/observe/` POST:observe=shift.validate [W]<br>`/shifts/{}/track/` GET:track=courier_track.read [W]<br>`/shifts/{}/work-summary/` GET:work_summary=shift.read [W] | ShiftViewSet |
| `/motorcycles/…` | `/motorcycles/` GET:list=motorcycle.read [W]; POST:create=motorcycle.manage [W]<br>`/motorcycles/{}/` GET:retrieve=motorcycle.read [W]; PATCH:partial_update=motorcycle.manage [W]<br>`/motorcycles/{}/unblock/` POST:unblock=motorcycle.unblock [W]<br>`/motorcycles/{}/uses/` GET:uses=motorcycle.read [W]<br>`/motorcycles/{}/void/` POST:void=motorcycle.manage [W] | MotorcycleViewSet |

**uploads**

| Path (after `/api/v1`) | method:action = permission [W/M callers, `-` none] | View |
|---|---|---|
| `/field/…` | `/field/uploads/` POST:create=field.upload [WM]<br>`/field/uploads/{}/content/` PUT:content=field.upload [WM]<br>`/field/uploads/{}/finalize/` POST:finalize=field.upload [WM]<br>`/field/uploads/{}/renew/` POST:renew=field.upload [WM] | UploadViewSet |
| `/attachments/…` | `/attachments/{}/download/` GET:download=per-attachment (get_permissions) [W] | AttachmentViewSet |

Outside the OpenAPI: router roots (`GET /api/v1/`), `GET /api/v1/schema/`, and `GET /api/v1/map-tiles/<extract>.pmtiles` (`geography.map_tiles.MapTilesView`, AllowAny; used by mobile `maps/map-tiles-cache.ts:28`).

## 2. Roles and permissions

Source: `backend/organizations/defaults.py` (`DEFAULT_PROFILE_PERMISSIONS`), seeded by `seed_organization_defaults` / `seed_default_profiles`; slugs in `organizations/services.py` `DEFAULT_PROFILE_SEEDS`. The seed is additive and idempotent: it records `seeded_permission_codes`, never re-grants a code an admin revoked, and skips profiles not created by the seed. Withdrawn defaults: entomologist loses `quadrant.read` and `user.operational_read`; regulatory loses `quadrant.read`.

Scope: a membership carries `scope = {centers:{mode,ids}, quadrants:{mode,ids}}`, mode `none|selected|all` (`organizations/scope.py`); profiles add scoped grants; `effective_scope(membership)` folds them (`organizations/services.py:206`). Per-object checks use `center_id` / `quadrant_id` of the instance (`core/permissions.py`).

`GET /api/v1/me/` (`organizations/views.py:85`, `MeSerializer` in `organizations/serializers.py:87`) returns: `user{id,username,email,first_name,last_name}`, `organization{id,slug,name,country,timezone,languages,epi_week,label_phone,support_contact,logo_url}` (null when several memberships and no `X-Organization`), `organizations[{slug,name}]`, `profiles[{slug,label_es,label_en}]`, `permissions[]`, `scope{centers,quadrants}`, `limits{void_reason_min_length,void_reason_max_length}`, `auth_policy{web_session_seconds}`, `support`, `notice{version,acknowledged}`, `is_platform_admin`, `must_change_password`.

Platform admin is not a profile: `platform_admin.PlatformAdmin` + `IsPlatformAdmin`, used only by the 9 `/platform/*` routes.

| Profile slug | # codes | Default permission codes (`resource: actions`) |
|---|---|---|
| courier (Repartidor) | 18 | catalog: read; center: read; community_activity: create/read; field: bootstrap/upload; field_event: sync; incident: create/read; motorcycle: read; notification: read; notification_preference: update; organization: read; rule_parameter: read; sample: collect/void; supply_assignment: receive/reconcile |
| supervisor | 50 | analytics.entomology: read; analytics.operations: read; catalog: read; center: read; community_activity: read/void; condition: create; courier_track: read; discrepancy: close/read; egg_count: void; field: upload; home: read; incident: close/create/read/reassign; intervention: create/read; inventory: reconcile; location: read; lot: create/read/update; motorcycle: read/service_clear/unblock; notification: read; notification_preference: update; organization: read; ovitrap: read; quadrant: close/read; reading: read; release: read; relocation: decide/read; removal: resolve; review_item: decide/read; rule_parameter: read; schedule: manage/read; shift: read/validate; supply_type: read; training: read; transfer: read/receive; user: operational_read |
| entomologist (Entomologo) | 38 | analytics.entomology: read; analytics.wolbachia: read; bag: dispose/receive; catalog: read; center: read; condition: create; egg_count: create/read; egg_paddle: reuse; field: upload; home: read; intervention: create/read; lab_method: read; lab_rejection: create; larval_survey: create/read; location: read; lot: read; material_request: read; notification: read; notification_preference: update; organization: read; pcr: manage/read; quadrant: lookup; reading: read; recount: create; risk_import: apply; rule_parameter: read; sample: read/receive/result_create; schedule: read; shipment: read; supply_type: read; user: lookup |
| community_promoter (Promotor) | 8 | catalog: read; center: read; community_activity: create/read; notification: read; notification_preference: update; organization: read; rule_parameter: read |
| coordinator | 30 | analytics.entomology: read; analytics.operations: read; analytics.wolbachia: read; catalog: read; center: read; community_activity: read/void; courier_track: read; field: upload; home: read; incident: close/create/read/reassign; notification: read; notification_preference: update; organization: read; ovitrap: read; pcr: manage/read; quadrant: publish/read; reading: read; release: read; relocation: read; review_item: read; rule_parameter: read; sampling_point: create; training: read; user: operational_read |
| warehouse (Almacen) | 27 | catalog: read; center: read; condition: create; discrepancy: read; field: upload; home: read; inventory: allocate/reconcile/write_off; location: create/read/update; lot: create/read/update; notification: read; notification_preference: update; organization: read; rule_parameter: read; supply_type: create/read/update; transfer: create/dispatch/read/receive; user: operational_read |
| regulatory | 16 | access_log: read; arco_request: manage/read; catalog: read; center: read; export: run; notification: read; notification_preference: update; organization: read; permit: manage/suspend; quadrant: lookup; release: read; rule_parameter: read; transfer_authorization: manage/read |
| government | 1 | portal: read |
| admin (Administrador) | 140 | access_log: read; analytics.entomology: read; analytics.operations: read; analytics.wolbachia: read; api_key: manage/read; arco_request: manage/read; bag: dispose/label/receive; catalog: read; catalog_item: activate/create/deactivate/update; center: create/deactivate/read/update; community_activity: create/read/void; condition: create; courier_track: read; device: read/revoke; discrepancy: close/read; egg_annotation: export; egg_count: create/read/void; egg_paddle: reuse; entomology_band_version: create/read; evaluation: create/read; export: run; field: bootstrap/upload; field_event: sync; home: read; incident: close/create/manage_type/read/reassign; intervention: create/read; inventory: allocate/reconcile/write_off; lab_method: manage/read/verify; lab_rejection: create; larval_module: enable; larval_survey: create/read/void; location: create/read/update; lot: create/label/read/update; material_request: read; motorcycle: manage/read/service_clear/unblock; notification: read; notification_preference: update; organization: read/update; ovitrap: label/read; pcr: manage/read; permit: manage/suspend; portal: manage/read; quadrant: close/lookup/publish/read; reading: read; recount: adjudicate/create; release: read; release_device: label; relocation: decide/read; removal: resolve; review_item: decide/read; risk_import: apply; role: read/update; rule_parameter: read; rule_parameter_version: create/read/void; sample: collect/label/read/receive/result_create/void; sampling_point: create; schedule: manage/read; shift: read/validate; shipment: read; supply_assignment: receive/reconcile; supply_type: create/deactivate/read/update; training: manage/read; transfer: create/dispatch/read/receive; transfer_authorization: manage/read; user: create/deactivate/lookup/operational_read/read/reveal_rfc/revoke_device_sessions/update |

Observations:
- `sample.collect` / `sample.void` (courier, admin) and `portal.read` (government) are required by no view: the first two are checked inside the `sample.collect` sync handler, the portal API is AllowAny.
- Codes required by views but held by NO default profile, admin included: `material_request.create|deliver|notify|void`, `shipment.create|void` (`backend/lab/shipments/views.py:82-83,122-125`). W38/W41 write actions need a manual grant in the W65 role matrix.
- Only admin holds `device.read`; supervisors do not, although `device.not_uploading` notices go to members with `device.read`.
- `community_promoter` has no `field.*` / `field_event.sync` code: a promoter cannot use the sync endpoints by default (only the courier and admin profiles can).
- Web never branches on profile names; guards use `GET /me/` `permissions[]` (`web/src/router/areas.ts`, `guards.ts`, `session/can.ts`). Every permission string used by web guards exists in the backend code set (checked).

## 3. Web (`web/`)

TanStack Router, code-defined. Public routes in `web/src/router/router.tsx`; area modules `web/src/<area>/routes.tsx` listed in `router/area-routes.ts`; areas with any-of `requiredPermissions` in `router/areas.ts`. Area guard `requireAreaAccess`; screen guard `requirePermission(area, me, code)`; `ForbiddenError` renders the area's no-permission state; `requireOrganization` forces `/change-password` when `must_change_password` (`router/guards.ts`).

### 3.1 Routes

`API module` = key of table 3.2 (calls found under that source folder).

| Route | Component | Screen | Permission gate | API module |
|---|---|---|---|---|
| /login | LoginPage (`auth/`) | W1 | public | auth |
| /forgot-password, /reset-password, /reset-password/$uid/$token (legacy) | ForgotPasswordPage, ResetPasswordPage, LegacyResetPasswordPage | W1 flow | public | auth |
| /select-organization | SelectOrganizationPage | W1 flow | session only | session |
| /change-password | ChangePasswordPage | W1 flow | session + must_change_password | auth |
| / | HomePage (`home/`) | W2 | any member | discovery (`home/summary`) |
| /search | SearchPage (`discovery/`) | W3 | `home.read` | discovery |
| /records/$recordType/$code | RecordHistoryPage | W4 | `home.read` | discovery |
| /notifications | W5Page | W5 | `notification.read` | notifications |
| /incidents, /incidents/$code | W6Page, W7Page | W6, W7 | `incident.read` | incidents |
| /operations | OperationsHome | area home | any of shift.read, review_item.read, relocation.read | operations |
| /operations/shifts | ShiftsPage | W29 list | `shift.read` | operations |
| /operations/shifts/$code | W29Page | W29 | `shift.read` | operations, operations/track, operations/work-summary |
| /operations/live | W28Page | W28 | `shift.read` | operations/live, operations/track |
| /operations/reviews | W30Page | W30 | `review_item.read` | operations/reviews |
| /operations/relocations | W31Page | W31 | `relocation.read` | operations/relocations |
| /scheduling | SchedulingHome | area home | any of schedule.read, intervention.read, risk_import.apply | scheduling |
| /scheduling/interventions | W32Page | W32 | `intervention.read` | scheduling |
| /quadrants/assignments | W25Page | W25 | `schedule.read` | scheduling |
| /quadrants/schedule | W26Page | W26 | `schedule.read` | scheduling |
| /quadrants/risk, /quadrants/risk/import | W27Page, RiskImportPage | W27 | `schedule.read` / `risk_import.apply` | scheduling |
| /quadrants | W22Page | W22 (+W24 section) | `quadrant.read` | quadrants/geography |
| /quadrants/$code/versions | W23Page | W23, W24 | `quadrant.read` | quadrants/geography |
| /quadrants/$code/points/$pointCode | PointPage | point record | `quadrant.read` | quadrants/point |
| /quadrants/editor | W23MapEditorPage | W23 map editor | `quadrant.read` | quadrants/editor |
| /quadrants/$code/closure | W33Page (`operations/closure`) | W33 | `quadrant.read` + `quadrant.close` | operations/closure |
| /releases | ReleasesHome | area home | `release.read` or `permit.manage` | releases |
| /releases/permit-types | W43Page | W43 | `permit.manage` | releases/permits |
| /releases/permits | W44Page | W44 | `permit.manage` | releases/permits, quadrants/editor |
| /releases/permits/$code | W45Page | W45 | `permit.manage` | releases/permits, releases/plan |
| /releases/records, /releases/records/$code | W46Page, W46DetailPage | W46 | `release.read` | releases/records |
| /releases/devices | W47Page | W47 | `release.read` | releases/devices |
| /community | W52Page | W52 | `community_activity.read` | community |
| /inventory | InventoryHome | area home | any of 8 inventory codes | inventory/hub |
| /inventory/supplies, /supplies/$code | W8Page | W8 | `supply_type.read` | inventory |
| /inventory/lots, /lots/$code, /lots/new | W9Page, W10Page | W9, W10 | `lot.read` / `lot.create` | inventory, inventory/lots |
| /inventory/lots/$code/conditions | W18Page | W18 | `lot.read` | inventory/conditions |
| /inventory/locations, /locations/$code | W11Page | W11 | `location.read` | inventory |
| /inventory/transfers, /transfers/$code | W12Page (record view = W13) | W12, W13 | `transfer.read` | inventory/transfers |
| /inventory/transfers/new | NewTransferPage | W12 create | `transfer.create` | inventory/transfers |
| /inventory/discrepancies, /discrepancies/$code | W14Page | W14 | `discrepancy.read` (`SD-` codes: `inventory.reconcile`) | inventory/transfers, inventory/allocation |
| /inventory/assignments, /assignments/new | DeliveryList, W15Page | W15 | `inventory.allocate` | inventory/allocation |
| /inventory/reconciliations | W16Page | W16 | `inventory.reconcile` | inventory/allocation |
| /inventory/write-offs | W17Page | W17 | `inventory.write_off` | inventory/allocation |
| /inventory/labels | W19Page | W19 | any `LABEL_PERMISSIONS` | inventory/labels |
| /lab | LabHome | area home | any lab code | lab |
| /lab/bags | W34Page | W34 | `bag.receive` | lab |
| /lab/egg-counts | W35Page | W35 | `egg_count.create` | lab |
| /lab/count-history | W35HistoryPage | W35 | `egg_count.read` | lab |
| /lab/egg-counts/$bagCode/annotate | W35AnnotationPage | W35 annotate | `egg_count.create`, `.read` (+`.void`, `catalog.read`) | lab |
| /lab/recounts | W36Page | W36 | `recount.create` or `recount.adjudicate` | lab |
| /lab/paddles | W37Page | W37 | `egg_paddle.reuse` | lab |
| /lab/shipments | W38Page | W38 | `shipment.read` | lab |
| /lab/write-offs | W39Page (`inventory/allocation`) | W39 | `bag.dispose` | inventory/allocation, lab |
| /lab/results | W40Page | W40 | `sample.read` | lab |
| /lab/material-requests | W41Page | W41 | `material_request.read` | lab |
| /lab/annotation-exports | W72Page | W72 | `egg_annotation.export` | lab |
| /lab/pcr, /pcr/new, /pcr/labs, /pcr/$code, /pcr/$code/results | PcrListPage, PcrNewPage, PcrLabsPage, PcrDetailPage, PcrResultsPage | none (PCR batches) | `pcr.read` / `pcr.manage` | lab/pcr |
| /fleet | FleetHome | area home | `motorcycle.read` | fleet |
| /fleet/motorcycles, /motorcycles/$code | W20Page, W21Page | W20, W21 | `motorcycle.read` | fleet |
| /people | PeopleHome | area home | area codes | people |
| /people/trainings | W50Page | W50 | training permissions (`ForbiddenError` in route) | people/trainings |
| /people/evaluations | W51Page | W51 | evaluation permissions | people/evaluations |
| /dashboards | DashboardsHome | area home | any dashboard code | dashboards |
| /dashboards/entomology, /entomology/counts (+/blocks/$blockCode redirect) | W53Page, W53CountsPage | W53 | `analytics.entomology.read` | dashboards, dashboards/figures |
| /dashboards/prevalence, /wolbachia-prevalence, /prevalence/samples (+/samples redirect) | W54Page, W54SamplesPage | W54 | `analytics.wolbachia.read` (+`sample.read`) | dashboards/prevalence |
| /dashboards/operations, /operations/sources | W55Page, SourcesPage | W55 | `analytics.operations.read` | dashboards/figures |
| /dashboards/comparison, /comparison/laboratory | W56Page, LaboratoryComparisonPage | W56 | any of operations / wolbachia / entomology read | dashboards/figures, dashboards/comparison |
| /regulatory | RegulatoryHome | area home | area codes | regulatory |
| /regulatory/exports | ExportsPage | W57 | `export.run` | regulatory/exports |
| /regulatory/arco-requests | ArcoPage | W58 | `arco_request.read` | regulatory/arco |
| /regulatory/data-transfers | DataTransfersPage | W59 | `transfer_authorization.read` | regulatory/transfers |
| /regulatory/access-log, /access-log/export-receipts | AccessLogPage | W60 | `access_log.read` | regulatory |
| /regulatory/retention | RetentionPage | W61 | `access_log.read` | regulatory/retention |
| /regulatory/portal-settings | PortalSettingsPage | none (portal admin) | `portal.manage` | regulatory/portal-settings |
| /settings | SettingsPage | area home | area codes | settings |
| /settings/rule-parameters, /$key | RuleParametersPage, RuleParameterPage | W62 | `rule_parameter_version.read` | rules |
| /settings/entomology-bands | EntomologyBandsPage | W62 family | `entomology_band_version.read` | rules |
| /settings/catalogs, /$slug | CatalogsPage | W63 | `catalog.read` | catalogs |
| /settings/incident-types | W64Page | W64 | `incident.manage_type` | settings/incident-types |
| /settings/roles | W65Page | W65 | `role.read` | settings/organization, people-admin |
| /settings/api-keys | ApiKeysPage | W66 | `api_key.read` | settings/api-keys |
| /settings/phones | PhonesPage | W67 (phones list only) | `device.read` | devices |
| /settings/organization | W68Page | W68 | `organization.read` | settings/organization |
| /settings/organization/centers, /centers/$code, /centers/$code/close | CentersListPage, CenterDetailPage, CenterClosePage | none (center admin) | `center.read` / `center.deactivate` | settings/organization, centers |
| /settings/users, /settings/users/$id | W48UsersPage, W49PersonPage | W48, W49 | `user.read` | people-admin |
| /platform, /platform/new-organization, /platform/$slug | OrganizationsPage, NewOrganizationWizard, OrganizationDetailPage | none (platform admin) | platform area (`IsPlatformAdmin` on API) | platform |
| /portal/$orgSlug, /trends, /map | PortalHome, PortalTrends, PortalMap | W69, W70 | public (AllowAny API) | portal |
| /dev/kit | KitGallery | dev only | dev build | - |
| /operations/quadrants; /scheduling/{plan,assignments,risk,risk/import} | redirects | - | - | - |

Screens W1..W72 without any web route or code: **W42** (larval studies EA-1) and **W71** (portal downloads). W24 is a section of the quadrant screen; W13 is the receive view inside `inventory/transfers/TransferRecord.tsx`. Routes with no W code in the design inventory: PCR batches (5), portal settings, center admin, entomology bands, platform admin. W67 covers only the phones list; app versions / signed APK upload have no backend or web code.

Hard-coded / mock data scan (`mock|fixture|stub|dummy|TODO|FIXME|hard-coded`, non-test `web/src`, `mobile/src`, `backend/`): no screen uses mock data. Only hits: `web/src/lab/trace/trace-fixtures.ts` (imported by tests only) and `web/src/kit-gallery/KitGallery.tsx` (`/dev/kit`, sample data by design). No TODO/FIXME in backend or mobile source.

### 3.2 API calls by web source folder

`G`/`P` = GET / non-GET (POST, PATCH, PUT, DELETE); `*` = path param; paths after `/api/v1`; literal call sites only.

| Web module (`web/src/...`) | Distinct endpoints called |
|---|---|
| api | G:auth/csrf |
| auth | P:auth/login, P:auth/password-change, P:auth/password-reset, P:auth/password-reset/confirm |
| catalogs | G:catalogs, G:catalogs/*/items, G:catalogs/*/items/*, P:catalogs/*/items, P:catalogs/*/items/reorder, P:catalogs/*/items/*, P:catalogs/*/items/*/activate, P:catalogs/*/items/*/deactivate |
| centers | G:centers, P:centers |
| community | G:catalogs/*/items, G:community-activities, G:community-activities/zone-options, P:catalogs/*/items, P:community-activities, P:community-activities/*/void |
| dashboards | G:blocks, G:dashboards/entomology, G:egg-counts, G:lookups/quadrants, G:readings, G:sampling-points, P:blocks, P:sampling-points |
| dashboards/comparison | G:analytics/comparison |
| dashboards/figures | G:dashboards/compare, G:dashboards/operations, G:fuel-loads, G:incidents, G:schedule, G:shifts, G:wolbachia-samples, P:incidents |
| dashboards/prevalence | G:dashboards/prevalence, G:wolbachia-samples |
| devices | G:devices |
| discovery | G:home/summary, G:records/*/*/history, G:search |
| fleet | G:attachments/*/download, G:fuel-loads, G:incidents, G:motorcycles, G:motorcycles/*, G:motorcycles/*/uses, G:motorcycles/*/responsibility-letters, G:motorcycles/*/services, G:shifts, P:field/uploads, P:field/uploads/*/content, P:field/uploads/*/finalize, P:field/uploads/*/renew, P:incidents, P:motorcycles, P:motorcycles/*, P:motorcycles/*/clear-fault, P:motorcycles/*/unblock, P:motorcycles/*/void, P:motorcycles/*/responsibility-letters, P:motorcycles/*/responsibility-letters/*/void, P:motorcycles/*/services, P:motorcycles/*/services/*/void |
| incidents | G:attachments/*/download, G:incident-types, G:incidents, G:incidents/context-options, G:incidents/*, G:incidents/*/owner-options, P:field/uploads, P:field/uploads/*/content, P:field/uploads/*/finalize, P:field/uploads/*/renew, P:incident-types, P:incidents, P:incidents/*/change-severity, P:incidents/*/close, P:incidents/*/comments, P:incidents/*/reassign, P:incidents/*/void |
| inventory | G:centers, G:discrepancies, G:locations, G:locations/owner-options, G:locations/placement-options, G:locations/*, G:locations/*/movements, G:locations/*/stock, G:lots, G:lots/*, G:supply-types, G:supply-types/protocol-incident-type-options, G:supply-types/*, G:transfers, P:centers, P:locations, P:locations/*, P:lots, P:lots/*, P:supply-types, P:supply-types/*, P:supply-types/*/deactivate, P:transfers |
| inventory/allocation | G:bags, G:courier-assignments, G:courier-assignments/suggestion, G:courier-assignments/*, G:locations, G:locations/*/stock, G:lookups/users, G:lots, G:reconciliations, G:supply-discrepancies, G:supply-discrepancies/*, G:write-offs, P:courier-assignments, P:courier-assignments/*, P:courier-assignments/*/release-cancellations, P:courier-assignments/*/release, P:inventory-intents, P:locations, P:lots, P:reconciliations/*/justify, P:reconciliations/*/returns/accept, P:write-offs, P:write-offs/*/void |
| inventory/conditions | G:lots, G:lots/*/condition-status, G:lots/*/conditions, P:lots, P:lots/*/conditions |
| inventory/hub | G:courier-assignments, G:discrepancies, G:locations, G:lots, G:reconciliations, G:supply-types, G:transfers, G:write-offs, P:courier-assignments, P:locations, P:lots, P:supply-types, P:transfers, P:write-offs |
| inventory/labels | G:bag-labels/unused, G:bags, G:egg-paddles, G:locations, G:lots, G:motorcycles, G:ovitrap-labels/unplaced, G:ovitraps, P:bag-labels, P:egg-paddles, P:locations, P:lots, P:motorcycles, P:ovitrap-labels |
| inventory/lots | G:lots, P:lots |
| inventory/transfers | G:discrepancies, G:discrepancies/*, G:transfers, G:transfers/preparation-locations, G:transfers/preparation-stock, G:transfers/*, G:transfers/*/resolve-code, P:discrepancies/*/close, P:field/uploads, P:field/uploads/*/content, P:field/uploads/*/finalize, P:field/uploads/*/renew, P:transfers, P:transfers/*/dispatch, P:transfers/*/receive |
| lab | G:attachments/*/download, G:bags, G:bags/*, G:blocks/*, G:centers/*, G:egg-counts, G:egg-counts/queue, G:egg-counts/*/annotation, G:egg-counts/*/void-context, G:egg-paddles, G:incidents/*, G:lab-reception-discrepancies, G:lab-receptions, G:lab/egg-annotation-exports, G:lab/egg-annotation-exports/*/download, G:locations/*, G:lookups/quadrants/*, G:lookups/users/*, G:lots/*, G:material-requests, G:ovitraps/*, G:pcr-batches/summary, G:readings/*, G:recounts, G:sampling-points/*, G:uieb-shipments, G:wolbachia-samples, P:bags/receive, P:bags/*/counts, P:bags/*/mark-missing, P:centers/*, P:egg-counts/*/void, P:egg-paddles, P:field/uploads, P:field/uploads/*/content, P:field/uploads/*/finalize, P:lab/egg-annotation-exports, P:locations/*, P:lots/*, P:material-requests, P:readings/*/receive, P:recounts/*/claim, P:uieb-shipments, P:wolbachia-samples/*/receive, P:wolbachia-samples/*/results |
| lab/pcr | G:external-labs, G:external-labs/*, G:pcr-batches, G:pcr-batches/eligible-samples, G:pcr-batches/eligible-samples/facets, G:pcr-batches/*, G:pcr-batches/*/events/*/evidence, G:pcr-batches/*/reports/*/file, G:pcr-batches/*/results-template, P:external-labs, P:external-labs/*, P:pcr-batches, P:pcr-batches/*/close, P:pcr-batches/*/ready, P:pcr-batches/*/receive, P:pcr-batches/*/reports, P:pcr-batches/*/results-preview, P:pcr-batches/*/results, P:pcr-batches/*/results/*/void, P:pcr-batches/*/ship, P:pcr-batches/*/undo, P:pcr-batches/*/void |
| lab/trace | G:attachments/*/download, G:bags/*/trace |
| lookups | G:centers, G:centers/*, G:external-labs, G:locations, G:locations/*, G:lookups/quadrants, G:lookups/quadrants/*, G:lookups/users, G:lookups/users/*, G:supply-types, G:supply-types/*, P:centers, P:centers/*, P:external-labs, P:locations, P:locations/*, P:supply-types, P:supply-types/* |
| notifications | G:me/notification-preferences, G:notifications, P:me/notification-preferences, P:notifications/read-all, P:notifications/*/read |
| operations | G:relocations, G:review-items, G:shifts, G:shifts/*, P:shifts/*/approve, P:shifts/*/observe |
| operations/closure | G:quadrants/*/closure, P:ovitrap-removals/*/resolve, P:quadrants/*/close, P:quadrants/*/closure/plan-removals |
| operations/live | G:shifts |
| operations/relocations | G:relocations, P:relocations/*/approve, P:relocations/*/reject |
| operations/reviews | G:review-items, G:review-items/*, P:review-items/*/accept, P:review-items/*/open-incident, P:review-items/*/void |
| operations/track | G:shifts/positions, G:shifts/*/track |
| operations/work-summary | G:shifts/*/work-summary |
| people | G:evaluations, G:trainings, P:evaluations, P:trainings |
| people-admin | G:memberships, G:memberships/*, G:roles, G:users, G:users/*, P:memberships, P:memberships/*/change-scope, P:roles, P:users, P:users/*, P:users/*/deactivate, P:users/*/reveal-rfc, P:users/*/revoke-device-sessions, P:users/*/temporary-password |
| people/evaluations | G:evaluation-notice-policy, G:evaluation-rubrics, G:evaluation-rubrics/*/versions, G:evaluations, G:evaluations/*/attempts, P:evaluation-rubrics, P:evaluation-rubrics/*/versions, P:evaluations |
| people/trainings | G:centers, G:quadrants, G:training-requirements, G:trainings, G:trainings/*/versions, G:users/operational, G:users/*/eligibility, G:users/*/trainings, P:centers, P:field/uploads, P:field/uploads/*/content, P:field/uploads/*/finalize, P:field/uploads/*/renew, P:quadrants, P:training-requirements/*/versions, P:trainings, P:trainings/*/versions, P:users/*/trainings |
| platform | G:platform/availability, G:platform/organizations, G:platform/organizations/*, G:platform/organizations/*/logo, P:platform/organizations, P:platform/organizations/*/admins, P:platform/organizations/*/apply-defaults, P:platform/organizations/*/centers, P:platform/organizations/*/logo, P:platform/organizations/*/reactivate, P:platform/organizations/*/suspend |
| portal | G:portal/*, G:portal/*/coverage, G:portal/*/releases-by-week |
| quadrants/editor | G:blocks, G:blocks/*/versions, G:permits, G:quadrants, G:quadrants/*/versions, G:release-points, G:sampling-points, G:sampling-points/*/versions, P:blocks, P:blocks/*/versions, P:permits, P:quadrants, P:quadrants/*/versions, P:release-points, P:release-points/*/move, P:sampling-points, P:sampling-points/*/versions |
| quadrants/geography | G:blocks, G:blocks/suggestion, G:blocks/*/versions, G:quadrants, G:quadrants/*/versions, G:sampling-points, G:sampling-points/*, G:sampling-points/*/versions, P:blocks, P:blocks/*/versions, P:quadrants, P:quadrants/*/versions, P:sampling-points, P:sampling-points/*/versions |
| quadrants/point | G:blocks/*, G:ovitraps, G:ovitraps/*/history, G:readings, G:sampling-points, P:sampling-points |
| regulatory | G:access-log, G:arco-requests, G:centers, G:data-transfers, G:export-log, G:lookups/quadrants, G:portal-settings, P:arco-requests, P:centers, P:data-transfers |
| regulatory/arco | G:arco-requests, G:arco-requests/*, P:arco-requests, P:arco-requests/*, P:arco-requests/*/resolve |
| regulatory/exports | G:export-jobs/*, G:export-jobs/*/download, G:export |
| regulatory/portal-settings | P:portal-settings/update |
| regulatory/retention | G:retention |
| regulatory/transfers | G:data-transfers, P:data-transfers, P:data-transfers/*/revoke |
| releases | G:permits, G:permits/*/versions/*/document, G:release-devices, G:releases, P:field/uploads, P:field/uploads/*/content, P:field/uploads/*/finalize, P:permits, P:release-devices |
| releases/devices | G:lots, G:release-devices, P:lots, P:release-devices, P:release-devices/bulk, P:release-devices/*/status |
| releases/permits | G:lookups/quadrants, G:permit-types, G:permits, G:permits/*, P:permit-types, P:permits, P:permits/*/suspend, P:permits/*/versions |
| releases/plan | G:lookups/users, G:release-points, P:permits/*/schedule, P:release-points |
| releases/records | G:releases, G:releases/* |
| rules | G:entomology-band-versions, G:rule-parameters, G:rule-parameters/*, G:rule-parameters/*/versions, P:entomology-band-versions, P:rule-parameters/*/versions, P:rule-parameters/*/versions/*/void |
| scan | G:bags/*, G:lots/*, P:lots/* |
| scheduling | G:catalogs/*/items, G:lookups/blocks, G:lookups/quadrants, G:lookups/users, G:quadrant-assignments, G:quadrant-assignments/history, G:quadrants, G:risk-categories, G:schedule, G:third-party-interventions, P:catalogs/*/items, P:quadrant-assignments, P:quadrants, P:risk-category-import-uploads, P:risk-category-imports, P:risk-category-imports/*/apply, P:schedule/generate, P:schedule/reassign-pending, P:third-party-interventions |
| session | G:me, G:portal-settings, P:auth/logout |
| settings | G:devices, G:users, P:users |
| settings/api-keys | G:api-keys, P:api-keys, P:api-keys/*/revoke |
| settings/incident-types | G:incident-types, G:incident-types/owner-options, G:incident-types/unconfigured-items, G:incident-types/*/versions, P:incident-types, P:incident-types/* |
| settings/organization | G:centers, G:centers/*, G:centers/*/readiness, G:locations, G:memberships, G:memberships/*, G:organization, G:organization/logo, G:quadrants, G:quadrants/*, G:roles, G:roles/*, P:centers, P:centers/*, P:centers/*/deactivate, P:centers/*/move-motorcycles, P:centers/*/move-stock, P:centers/*/reactivate, P:locations, P:memberships, P:memberships/*/change-scope, P:organization, P:organization/logo, P:quadrants, P:roles, P:roles/*/permissions |
| void | G:catalogs/*/items, P:catalogs/*/items |

## 4. Mobile (`mobile/`)

React Native with a custom stack navigator (`navigation/routes.ts`, `feature-routes.ts`, `screen-registry.ts`, `ScreenRouter.tsx`). Offline-first: screens write local SQLite (`db/`) and the outbox (`outbox/outbox-repository.ts`); `sync/sync-engine.ts` posts batches to `POST /field/sync/`. Auth: `POST /auth/login/`, `POST /auth/refresh/` (device bearer token). Event types below are string literals found in each feature (grep), not a verified producer map.

| Route name | Screen (file) | Code | Outbox event types | Server calls |
|---|---|---|---|---|
| (auth) login / unlock | `screens/auth/LoginScreen`, `UnlockScreen` | P1, P2 | - | POST auth/login, POST auth/refresh |
| home | `screens/HomeScreen`, `features/shift-open/HomeTiles` | P3 (home) | - | GET me |
| openShift | `features/shift-open/OpenShiftScreen` | P3-P7 | shift.open | GET field/catalog, field/rules; map tiles `GET map-tiles/<extract>.pmtiles` |
| supplyReceipt | `features/supply-receipt/P8Screen` | P8 | supplies.receive | upload evidence |
| day | `features/day/P9Screen` | P9 | - | GET field/bootstrap |
| map | `features/day/P10Screen` | P10 | - | GET field/zones |
| qrScanner | `features/scanner/P11Screen` | P11, P21 | - | - |
| supplyDetail | `features/scanner/P12Screen` | P12 | - | - |
| ovitrapCapture | `features/ovitrap-check/OvitrapScreen` | P13, P14 | ovitrap.place, ovitrap.check | GET field/catalog, field/rules, field/ovitrap-labels, field/bag-labels |
| ovitrapScanner | `features/ovitrap-check/ScannerScreen` | P11 variant | - | - |
| ovitrapReplace / Relocate / Remove | `features/ovitrap-lifecycle/LifecycleRoute` | P15, P16, P17 | ovitrap.replace, ovitrap.relocate, ovitrap.remove | GET me, field/catalog, field/rules, field/ovitrap-advisories/{id} |
| releaseCapture | `features/releases/P18Screen` | P18, P19 | release.record | upload evidence |
| sampleCapture | `features/samples/P20Screen` | P20 | sample.collect | upload evidence |
| fuel | `features/fuel/P22Screen` | P22 | fuel.load | upload evidence |
| incidents | `features/incidents/P23Screen` | P23 | incident.report, incident.comment | GET incident-types, incidents/mine; POST incidents/{id}/read-cursor |
| emergency | `features/incidents/P24Screen` | P24 | emergency.accident | - |
| communityActivity | `features/community/CommunityScreen` | P25 | community.activity | GET community-activities/zone-options, field/catalog, field/rules |
| closeShift | `features/shift-close/CloseShiftScreen` | P26, P27 | shift.close, supplies.reconcile | - |
| inbox | `screens/InboxScreen` | P28 | - | notices come with sync/bootstrap; `/notifications/` not called |
| noticeDetail, shiftReply | `features/shift-reply/` | P28 detail | shift.observation_reply | - |
| history | `features/history/P29Screen` | P29 | record.void | - |
| training | `features/training/P30Screen` | P30 | - | GET/POST evaluations, GET/POST users/{id}/trainings |
| settings | `screens/SettingsScreen` | P31 | record.void (diagnostic `settings/test-event.ts`) | - |
| (overlay) speed lock | `features/safety/P32Screen` | P32 | - | - |
| calendar, calendarTrack | `features/calendar/P33Screen`, `P33bScreen` | P33, P33b | - | - |
| motorcycleChange | `features/motorcycle-change/` | none | shift.motorcycle_change (+incident.report) | - |
| diagnostics, help, stylePreview | `features/diagnostics`, `features/help`, `screens/StylePreviewScreen` (dev) | none | - | - |
| (background) track recorder | `features/track/track-store.ts` | - | track.segment | - |

Mobile literal endpoints (24 operations of 430): `POST /field/sync/`, `GET /field/bootstrap|catalog|rules|zones|ovitrap-labels|bag-labels/`, `GET /field/ovitrap-advisories/{id}/`, `POST /field/uploads/` + `{id}/content|finalize|renew`, `GET /incidents/mine/`, `POST /incidents/{id}/read-cursor/`, `GET /incident-types/`, `GET /community-activities/zone-options/`, `GET|POST /evaluations/`, `GET|POST /users/{id}/trainings/`, `GET /me/`, `POST /auth/login|refresh/`, plus `GET /map-tiles/*.pmtiles`. No mobile call to `logout`, `password-reset`, `notifications`, `privacy-notice`.

Event coverage: 20 of the 22 registered event types have a mobile string literal; `transfer.dispatch` and `transfer.receive` have none (web uses REST `POST /transfers/{id}/dispatch|receive`).

## 5. Endpoints with no web or mobile caller

Method: for each of the 430 OpenAPI operations, search non-test `web/src` and `mobile/src` for the literal path string. **85 operations have no literal anywhere (orphans)**; 27 more have the literal but with another method or a variable path (treated as used; e.g. `shifts/{id}/approve`, `relocations/{id}/approve`, `portal/{slug}/*`). Dynamic shapes (`/api/v1/<resource>/export/`, `/records/${type}/${code}/history/`) matched by shape. Spot checks: PDF labels are rendered in the browser from list rows (`web/src/labels/label-kinds.ts`, `inventory/labels/label-query.ts`), so the `labels`/`label-prints` endpoints are unused.

| Group | Orphan operations | Note |
|---|---|---|
| analytics | GET /analytics/entomology/, GET /analytics/operations/, GET /analytics/wolbachia-prevalence/ | legacy; web uses `/dashboards/*` (only `analytics/comparison/` is called) |
| api-keys | GET /api-keys/{id}/ |  |
| bags | GET /bags/{id}/label-prints/, GET /bags/{id}/labels/, POST /bags/{id}/recount/, POST /bags/{id}/rejections/ | labels, label-prints, recount, rejections unused |
| community-activities | GET /community-activities/{id}/ |  |
| data-transfers | GET /data-transfers/{id}/ |  |
| devices | GET /devices/{id}/, POST /devices/{id}/revoke/ | W49 uses `users/{id}/revoke-device-sessions` instead |
| egg-annotations | GET /egg-annotations/, GET /egg-annotations/{public_id}/ | web uses `egg-counts/{id}/annotation` |
| egg-counts | GET /egg-counts/{id}/ |  |
| egg-paddles | POST /egg-paddles/{id}/bindings/, GET /egg-paddles/{id}/reuses/, POST /egg-paddles/{id}/reuses/ |  |
| entomology-band-versions | GET /entomology-band-versions/{id}/ |  |
| evaluation-notice-policy | POST /evaluation-notice-policy/versions/ | publish version: no UI |
| evaluations | GET /evaluations/{id}/, GET /evaluations/{id}/correction-frame/, POST /evaluations/{id}/revisions/, POST /evaluations/{id}/void/ | detail, revise, void, correction-frame unused |
| health | GET /health/ | infra probe |
| institution | GET /institution/{indicator}/ | external API-key consumers, not UI |
| inventory-intents | GET /inventory-intents/{id}/ |  |
| lab-methods | GET /lab-methods/, POST /lab-methods/, GET /lab-methods/{id}/, GET /lab-methods/{id}/versions/, POST /lab-methods/{id}/versions/, POST /lab-methods/{id}/versions/{version}/verify/, POST /lab-methods/{id}/versions/{version}/withdraw/ | no web screen (method versions / verify / withdraw) |
| lab-qa-policy | GET /lab-qa-policy/, POST /lab-qa-policy/versions/ | no UI |
| lab-reception-discrepancies | GET /lab-reception-discrepancies/{id}/ |  |
| lab-reception-incident-policy | GET /lab-reception-incident-policy/, POST /lab-reception-incident-policy/versions/ | no UI |
| lab-rejections | GET /lab-rejections/, GET /lab-rejections/{id}/, POST /lab-rejections/{id}/void/, GET /lab-rejections/{id}/void-context/ | no web screen |
| lab/egg-annotation-exports | GET /lab/egg-annotation-exports/{id}/ |  |
| larval-module | GET /larval-module/, POST /larval-module/ | W42 not built |
| larval-protocols | GET /larval-protocols/ | W42 not built |
| larval-surveys | GET /larval-surveys/, POST /larval-surveys/, GET /larval-surveys/{id}/, POST /larval-surveys/{id}/void/ | W42 not built |
| lookups/blocks | GET /lookups/blocks/{id}/ |  |
| lots | GET /lots/{id}/label-prints/, GET /lots/{id}/labels/ | PDF label endpoints unused |
| material-requests | GET /material-requests/{id}/, POST /material-requests/{id}/cenaprece-notification/, POST /material-requests/{id}/deliver/, POST /material-requests/{id}/void/ | detail, deliver, void, cenaprece-notification unused |
| ovitraps | GET /ovitraps/{id}/label-prints/, GET /ovitraps/{id}/labels/ | PDF label endpoints unused |
| portal | GET /portal/{org_slug}/logo/ |  |
| privacy-notice | GET /privacy-notice/, POST /privacy-notice/acknowledgments/ | no UI anywhere |
| reconciliations | GET /reconciliations/{id}/ |  |
| recount-requests | GET /recount-requests/ | no UI |
| recounts | POST /recounts/{id}/adjudicate/, POST /recounts/{id}/independence-attestations/ | adjudicate / attestations: no UI (W36 only claims) |
| release-devices | GET /release-devices/{id}/label-prints/, GET /release-devices/{id}/labels/, GET /release-devices/{id}/ | PDF labels; detail GET unused |
| release-points | GET /release-points/{id}/ |  |
| rule-parameters | GET /rule-parameters/{parameter_key}/versions/{id}/ |  |
| supply-types | GET /supply-types/{supply_id}/material-mappings/, POST /supply-types/{supply_id}/material-mappings/, GET /supply-types/{supply_id}/transit-policies/, POST /supply-types/{supply_id}/transit-policies/ | transit-policies, material-mappings: no UI |
| uieb-shipments | GET /uieb-shipments/{id}/, POST /uieb-shipments/{id}/void/ | detail, void unused |
| users | GET /users/{subject_id}/evaluation-notices/, GET /users/{subject_id}/trainings/{certification_id}/revocations/, POST /users/{subject_id}/trainings/{certification_id}/revoke/ | evaluation-notices, training revoke / revocations unused |
| wolbachia-samples | GET /wolbachia-samples/{id}/label-prints/, GET /wolbachia-samples/{id}/labels/, GET /wolbachia-samples/{id}/ | PDF labels unused |
| write-offs | GET /write-offs/{id}/ |  |

Total orphans: 85 of 430 (about 20%).

## 6. Cross-check against `packages/api-client`

Concrete evidence only (generated types vs what screens assume):

1. `GET /portal-settings/` is typed as an array but returns one object. `PortalSettingsViewSet.list` returns a single dict (`backend/privacy/views.py:422-427`); the OpenAPI emits `PortalSettings[]` (`packages/api-client/openapi.yaml:15478-15501`); web double-casts (`web/src/regulatory/reg-queries.ts:228-230`).
2. Portal JSON is hand-parsed with `asRecord` and `geometry as unknown as Polygon` (`web/src/portal/portal-data.ts:125-138`) although `PortalCoverage` is a typed schema.
3. Mobile casts validated local rows to client schemas with `as unknown as` (`mobile/src/features/samples/projection-contract.ts:39,72,77,102`, `ovitrap-lifecycle/advisory-contract.ts:110`, `draft-context.ts:63`): runtime-validated, not type-driven.
4. No other `@ts-expect-error` / `@ts-ignore` against generated schemas in `web/src` or `mobile/src`. OpenAPI is current: its 430 operations equal the resolver's 430.

## 7. Most notable findings

1. W42 (larval studies) and W71 (portal downloads) have no web route. The larval backend is complete (`backend/lab/urls.py:45-47`: `larval-surveys`, `larval-protocols`, `larval-module`) with zero callers.
2. 85 of 430 operations (~20%) have no caller. Biggest clusters: lab methods / QA policy / reception-incident policy (`backend/lab/urls.py:28-36`), recount adjudication and attestations, lab rejections, evaluation detail/revise/void, privacy notice, PDF label endpoints (`backend/reporting/views.py:70`).
3. Legacy `/analytics/{operations,entomology,wolbachia-prevalence}/` (`backend/analytics/urls.py:30-44`) are replaced by `/dashboards/*` and unused; only `/analytics/comparison/` (`urls.py:45`) is still called (`web/src/dashboards/comparison/comparison-query.ts:115`).
4. Privacy notice (`GET /privacy-notice/`, `POST /privacy-notice/acknowledgments/`, `/me/` `notice`) has no UI in web or mobile (`docs/decisions.md` row 205 leaves gating to the owning workflows).
5. Six permission codes required by views are in no default profile, admin included: `material_request.{create,deliver,notify,void}`, `shipment.{create,void}` (`backend/lab/shipments/views.py:82-83,122-125`). W38/W41 write actions are unreachable until an admin edits roles in W65.
6. `transfer.dispatch` / `transfer.receive` have sync handlers (`backend/inventory/transfers/dependencies.py:40,86`) but no mobile producer; web uses REST `POST /transfers/{id}/dispatch|receive`. Two parallel contracts for one action.
7. W67 is half built: only the phones list (`web/src/devices/permissions.ts:2`, `/settings/phones`); no endpoint or screen for published/minimum app version or APK upload.
8. `GET /portal-settings/` schema/type mismatch worked around by a double cast (`web/src/regulatory/reg-queries.ts:230`).
9. Only admin holds `device.read` (`backend/organizations/defaults.py` ADMIN_CODES); supervisors never get the `device.not_uploading` notices that target `device.read` holders (`backend/notifications/operations.py`).
10. [ASSUMPTION to confirm] The promoter default has no `field.bootstrap` / `field_event.sync`, so a promoter cannot use the phone sync; community activities (`community.activity`, P25) are then web-only (W52) for promoters. Web and mobile screens use no mock data (only `trace-fixtures.ts` for tests and `/dev/kit`).
