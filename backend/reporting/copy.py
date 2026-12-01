"""Label copy, es-MX by default.

[ASSUMPTION] The labels are printed in the organization's language, es-MX; the PDF is a
physical artifact, not an API response, so it cannot be translated by the clients. Per-organization
translation stays in #121.
"""

TITLES = {
    "ovitrap": "Ovitrampa en uso\nNo retirar",
    "bag": "Bolsa de lectura",
    "lot": "Lote",
    "release-device": "Liberación",
    "sample": "Wolbachia",
}
OVITRAP_NOTICE = "Vigilancia del mosquito del dengue. Si tienes dudas, llama:"
PADDLE_PRESENT = "Papeleta presente"
HAS_EGGS = "Tiene huevos"
YES = "Sí"
NO = "No"
ELLIPSIS = "…"
