"""Register geography projections from AppConfig.ready; no import-time registration."""

from field_sync.producers import MapManifestSerializer
from field_sync.projection_serializers import (
    QuadrantReferenceSerializer,
    SamplingPointBundleSerializer,
)
from geography.map_extracts import build_map_manifests
from geography.selectors import build_quadrant_references, build_sampling_points


def register_geography_producers() -> None:
    from field_sync.producers import BundleProducer, register

    register(BundleProducer("quadrants", 2, build_quadrant_references, QuadrantReferenceSerializer))
    register(
        BundleProducer("sampling_points", 1, build_sampling_points, SamplingPointBundleSerializer)
    )
    register(BundleProducer("map_manifests", 1, build_map_manifests, MapManifestSerializer))
